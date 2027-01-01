import type { RandomThrowKind } from "../registry";
import { assemblePrompt } from "../../prompts";
import { t } from "../../i18n";
import { runLLMWithHistory } from "../../llm";

export const demoThrows: RandomThrowKind[] = [
  {
    name: "factoid", cfgFlag: "factoid", probKey: "factoid_prob",
    handler: (ctx) => runLLMWithHistory(
      ctx.cfg,
      assemblePrompt([t(ctx.cfg.lang, "demo_factoid_prompt")], ctx),
      ctx.chatData.history, ctx.textRaw, ctx.msg, { ctx, kind: "throw:factoid" },
    ),
  },
];
