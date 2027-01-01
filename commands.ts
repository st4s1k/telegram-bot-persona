import type { RegisteredCommand } from "../registry";
import { t } from "../../i18n";
import { getUserName, chatAliases } from "../../utils";
import { updatePersonaState } from "../../storage";
import { runLLMWithHistory } from "../../llm";
import { traceEvent } from "../../trace";
import { buildJokePrompt } from "./prompts";
import { demoStateSchema, energyLevel } from "./state";

export const demoCommands: RegisteredCommand[] = [
  {
    type: "dice", defaultCmd: "/dice", skipHistory: true, menuDesc: "demo_menu_dice",
    handler: async (ctx, mode) => {
      const nums = (mode.argText || "").split(/\s+/).map(Number).filter(Number.isFinite);
      const dflt = Number(ctx.cfg.dice_max) || 100;
      let [min, max] = [1, dflt];
      if (nums.length === 1) max = nums[0];
      else if (nums.length >= 2) [min, max] = nums;
      if (min > max) [min, max] = [max, min];
      const roll = Math.floor(Math.random() * (max - min + 1)) + min;
      return t(ctx.cfg.lang, "demo_roll", getUserName(ctx.msg, ctx.cfg.lang, chatAliases(ctx)), roll, min, max);
    },
  },

  {
    type: "energy", defaultCmd: "/energy", skipHistory: true, menuDesc: "demo_menu_energy",
    state: demoStateSchema,
    handler: async (ctx, mode) => {
      const arg = (mode.argText || "").trim();
      if (!arg) return t(ctx.cfg.lang, "demo_energy_show", energyLevel(ctx));
      const n = parseInt(arg, 10);
      if (!Number.isFinite(n) || n < 0 || n > 5) return t(ctx.cfg.lang, "demo_energy_err");
      updatePersonaState(ctx, { energy: n });
      return t(ctx.cfg.lang, "demo_energy_set", n);
    },
  },

  {
    type: "joke", defaultCmd: "/joke", llm: true, menuDesc: "demo_menu_joke",
    handler: async (ctx, mode) => {
      const topic = (mode.argText || "").trim();
      const style = String(ctx.cfg.joke_style || "classic");
      const userMsg = topic ? t(ctx.cfg.lang, "demo_joke_user_msg", topic) : t(ctx.cfg.lang, "demo_joke_user_msg_any");
      await traceEvent(ctx, "persona", { kind: "joke", detail: { topic, style } });
      return runLLMWithHistory(
        ctx.cfg,
        buildJokePrompt(topic, style, ctx),
        ctx.chatData.history,
        userMsg,
        ctx.msg,
        { forceAppendUser: true, ctx, kind: "joke" },
      );
    },
  },
];
