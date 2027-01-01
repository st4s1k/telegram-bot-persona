#!/usr/bin/env node
import { execSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, copyFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline/promises";
import { randomBytes } from "node:crypto";

const HERE = dirname(fileURLToPath(import.meta.url));
const PACK_DIR = join(HERE, "..");
const ENGINE_DIR = join(HERE, ".engine");
const ENGINE_REPO = process.env.ENGINE_REPO || "https://github.com/st4s1k/telegram-bot-engine.git";
const WRANGLER = join(HERE, "wrangler.jsonc");

const log = (m) => console.log(`\n▶ ${m}`);
const die = (m) => { console.error(`\n✖ ${m}`); process.exit(1); };
const firstMatch = (s, re) => { const m = String(s).match(re); return m ? m[1] : null; };

function sh(cmd, opts = {}) { execSync(cmd, { stdio: "inherit", cwd: HERE, ...opts }); }
function cap(cmd, opts = {}) { return execSync(cmd, { encoding: "utf8", stdio: ["pipe", "pipe", "inherit"], cwd: HERE, ...opts }); }
function safe(cmd) { try { return cap(cmd); } catch (e) { return String(e.stdout || "") + String(e.stderr || "") + String(e.message || ""); } }
const AUTH_ERR = /code:\s*10000|Authentication error|workers\.api\.error\.unauthorized/i;
async function ask(question, def = "") {
  if (!process.stdin.isTTY) return def;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try { return (await rl.question(`  ${question}${def ? ` [${def}]` : ""}: `)).trim() || def; }
  finally { rl.close(); }
}

const [maj, min] = process.versions.node.split(".").map(Number);
if (maj < 22 || (maj === 22 && min < 5)) die(`Node 22.5+ required (you have ${process.versions.node}) — the engine + its setup use node:sqlite/recent APIs.`);

const DEV_VARS = join(HERE, ".dev.vars");
const env = existsSync(DEV_VARS) ? Object.fromEntries(
  readFileSync(DEV_VARS, "utf8").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"))
    .map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }),
) : {};
const clean = (v) => (v && !v.includes("your-")) ? v : "";
async function need(key, label, required) {
  env[key] = clean(env[key]);
  if (env[key]) return;
  if (!process.stdin.isTTY) { if (required) die(`${key} is required — add it to .dev.vars (no terminal to prompt).`); return; }
  const v = (await ask(label, "")).trim();
  if (v) env[key] = v; else if (required) die(`${key} is required.`);
}
await need("TELEGRAM_BOT_TOKEN", "Telegram bot token (from @BotFather)", true);
await need("OPENROUTER_API_KEY", "OpenRouter API key (openrouter.ai/keys)", true);
await need("OPENROUTER_PROVISIONING_KEY", "OpenRouter provisioning key — optional, Enter to skip", false);
if (!clean(env.TELEGRAM_WEBHOOK_SECRET)) env.TELEGRAM_WEBHOOK_SECRET = randomBytes(16).toString("hex");
writeFileSync(DEV_VARS, Object.entries(env).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join("\n") + "\n");

if (!existsSync(join(HERE, "node_modules", "wrangler"))) { log("Installing local wrangler"); sh("npm install"); }

let wj = readFileSync(WRANGLER, "utf8");
const jsonStr = (v) => String(v).replace(/\\/g, "\\\\").replace(/"/g, '\\"');

let bot;
try {
  const r = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/getMe`);
  const d = await r.json();
  if (!d?.ok) die(`Telegram rejected the bot token (getMe): ${d?.description || "invalid"}. Fix TELEGRAM_BOT_TOKEN in .dev.vars.`);
  bot = d.result;
} catch (e) { die(`Couldn't reach Telegram getMe (${e.message}). Check your network and TELEGRAM_BOT_TOKEN.`); }
const derivedName = bot.username.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-+|-+$/g, "") || "my-bot";

const sysTz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } })();
const adminUser = (await ask("Your Telegram @username for /admin (blank = none)", "")).replace(/^@+/, "");
const botLang = await ask("Bot UI language code (en, ru, …)", "en");
const botTz = await ask("Timezone (IANA, e.g. Europe/Berlin)", sysTz);

const idFills = {
  "<your-bot-name>": derivedName,
  "<Your Bot>": bot.first_name,
  "<your_bot>": bot.username,
  "<your_username>": adminUser,
};
for (const [ph, val] of Object.entries(idFills)) wj = wj.split(ph).join(jsonStr(val));
wj = wj.replace('"BOT_LANG": "en"', `"BOT_LANG": "${jsonStr(botLang)}"`).replace('"BOT_TZ": "UTC"', `"BOT_TZ": "${jsonStr(botTz)}"`);
writeFileSync(WRANGLER, wj);

let who;
try { who = cap("npx wrangler whoami"); }
catch {
  if (!process.stdin.isTTY) die("Not authenticated. Run `npx wrangler login` once locally, or set CLOUDFLARE_API_TOKEN (e.g. in CI).");
  log("Not logged in to Cloudflare — running `wrangler login` (a browser tab opens; click Authorize)…");
  sh("npx wrangler login");
  who = cap("npx wrangler whoami");
}
const acct = firstMatch(who, /([0-9a-f]{32})/i);
if (!acct) die("Couldn't read your account id from `wrangler whoami`. Set account_id in wrangler.jsonc and re-run.");
wj = wj.split("<your-cloudflare-account-id>").join(acct);
writeFileSync(WRANGLER, wj);
const workerName = derivedName;
log(`Bot @${bot.username} ("${bot.first_name}") → worker "${workerName}", account ${acct}, lang ${botLang}, tz ${botTz}`);
if (!adminUser) console.log("  (no admin set — add ADMIN_USERNAMES to wrangler.jsonc `vars` later for /admin.)");
if (botTz !== "UTC") console.log(`  (BOT_TZ=${botTz}; the daily-summary cron stays "0 8 * * *" UTC — adjust crons in wrangler.jsonc if you enable daily_summary.)`);

if (!existsSync(ENGINE_DIR)) { log("Cloning the engine into ./.engine"); sh(`git clone --depth 1 ${ENGINE_REPO} "${ENGINE_DIR}"`); }
else { log("Updating ./.engine"); try { sh(`git -C "${ENGINE_DIR}" pull --ff-only`); } catch { } }
log("Installing engine deps + staging this pack (PERSONA_PACK)");
sh("npm ci", { cwd: ENGINE_DIR, env: { ...process.env, PERSONA_PACK: PACK_DIR } });

const ragOn = /"ENABLE_RAG":\s*"(?:true|1|yes|on)"/i.test(wj);
const dbName = (firstMatch(wj, /"database_name":\s*"([^"]+)"/) || "").replace(/^<.*>$/, "") || `${workerName}-db`;
const vecName = (firstMatch(wj, /"index_name":\s*"([^"]+)"/) || "").replace(/^<.*>$/, "") || `${workerName}-memory`;

if (wj.includes("<your-d1-database-id>")) {
  log(`Creating D1 database "${dbName}"`);
  let out = safe(`npx wrangler d1 create ${dbName}`);
  let id = firstMatch(out, /["']?database_id["']?\s*[:=]\s*["']?([0-9a-fA-F-]{36})/);
  if (!id) { id = firstMatch(safe(`npx wrangler d1 info ${dbName}`), /([0-9a-fA-F-]{36})/); }
  if (!id) die(`Couldn't get the D1 id. Run \`npx wrangler d1 create ${dbName}\` yourself and paste database_id into wrangler.jsonc.`);
  wj = wj.replace("<your-db-name>", dbName).replace("<your-d1-database-id>", id);
  writeFileSync(WRANGLER, wj);
}
if (wj.includes("<your-kv-namespace-id>")) {
  log("Creating KV namespace (binding KV)");
  const out = safe(`npx wrangler kv namespace create KV`);
  const id = firstMatch(out, /["']?\bid["']?\s*[:=]\s*["']?([0-9a-fA-F]{32})/);
  if (!id) die("Couldn't get the KV id. Run `npx wrangler kv namespace create KV` yourself and paste id into wrangler.jsonc.");
  wj = wj.replace("<your-kv-namespace-id>", id);
  writeFileSync(WRANGLER, wj);
}
if (wj.includes("<your-vectorize-index>")) {
  log(`Creating Vectorize index "${vecName}"`);
  const vout = safe(`npx wrangler vectorize create ${vecName} --dimensions=1024 --metric=cosine`);
  if (AUTH_ERR.test(vout) && !/already exists/i.test(vout)) {
    die(`Vectorize create failed (auth/scope) — your token needs Vectorize:Edit. Last output:\n${vout.slice(-400)}`);
  }
  wj = wj.replace("<your-vectorize-index>", vecName);
  writeFileSync(WRANGLER, wj);
}

copyFileSync(WRANGLER, join(ENGINE_DIR, "wrangler.jsonc"));
log("Setting worker secrets from .dev.vars");
for (const k of ["TELEGRAM_BOT_TOKEN", "OPENROUTER_API_KEY", "OPENROUTER_PROVISIONING_KEY", "TELEGRAM_WEBHOOK_SECRET"]) {
  if (!env[k]) continue;
  const r = spawnSync("npx", ["wrangler", "secret", "put", k], { cwd: ENGINE_DIR, input: env[k] + "\n", stdio: ["pipe", "inherit", "inherit"], shell: true });
  if (r.status !== 0) die(`Failed to set secret ${k}.`);
}

log(`Applying D1 migrations to "${dbName}"`);
sh(`npx wrangler d1 migrations apply ${dbName} --remote`, { cwd: ENGINE_DIR });

log("Deploying the worker");
let dep;
try { dep = cap("npx wrangler deploy", { cwd: ENGINE_DIR }); }
catch (e) { die(`Deploy failed:\n${(String(e.stdout || "") + String(e.stderr || "")).slice(-900)}\nFix the issue above and re-run \`npm run setup\`.`); }
process.stdout.write(dep);
const url = firstMatch(dep, /(https:\/\/[^\s]+\.workers\.dev)/);
if (!url) die("Deployed, but couldn't read the worker URL. Run `node setWebhook.mjs https://<your-worker-url>` manually.");

log(`Registering the Telegram webhook → ${url}`);
sh(`node "${join(HERE, "setWebhook.mjs")}" ${url}`, {
  env: { ...process.env, TELEGRAM_BOT_TOKEN: env.TELEGRAM_BOT_TOKEN, ...(env.TELEGRAM_WEBHOOK_SECRET ? { TELEGRAM_WEBHOOK_SECRET: env.TELEGRAM_WEBHOOK_SECRET } : {}) },
});

console.log("\n✅ Done. Open Telegram and message your bot. Re-run `npm run setup` any time to redeploy.");
