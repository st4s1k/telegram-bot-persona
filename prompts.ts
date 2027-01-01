import { assemblePrompt } from "../../prompts";
import { t } from "../../i18n";
import type { Ctx } from "../../types";

export function buildJokePrompt(topic: string, style: string, ctx: Ctx): string {
  const lang = ctx.cfg.lang;
  const topicLine = topic ? t(lang, "demo_joke_topic", topic) : t(lang, "demo_joke_topic_any");
  return assemblePrompt([t(lang, "demo_joke_prompt", topicLine, style)], ctx);
}
