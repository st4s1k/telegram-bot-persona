const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error("Set TELEGRAM_BOT_TOKEN in the environment.");
  process.exit(1);
}
const api = (method) => `https://api.telegram.org/bot${token}/${method}`;
const arg = process.argv[2];

async function call(method, body) {
  const res = await fetch(api(method), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const data = await res.json().catch(() => null);
  console.log(method, "→", JSON.stringify(data, null, 2));
  if (!data?.ok) process.exit(1);
}

if (arg === "--info") {
  await call("getWebhookInfo");
} else if (arg === "--delete") {
  await call("deleteWebhook", { drop_pending_updates: false });
} else {
  const url = arg || process.env.WORKER_URL;
  if (!url || !/^https:\/\//.test(url)) {
    console.error("Pass the worker URL: node setWebhook.mjs https://your-bot.workers.dev");
    process.exit(1);
  }
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  await call("setWebhook", {
    url,
    allowed_updates: ["message", "edited_message", "callback_query"],
    ...(secret ? { secret_token: secret } : {}),
  });
  await call("getWebhookInfo");
}
