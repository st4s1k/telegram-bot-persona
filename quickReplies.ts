import type { QuickReplyRule } from "../registry";

export const YESNO_TOKENS: Record<string, string> = { "yes": "demo_yesno_yes", "no": "demo_yesno_no" };

const RE_HELLO = /\b(hi|hello|hey)\b/iu;

export const demoQuickReplies: QuickReplyRule[] = [
  { cfgFlag: "greet_back", probKey: "greet_prob", test: (s) => RE_HELLO.test(s), responses: "demo_greet_responses" },
  { cfgFlag: "yesno", tokenTable: YESNO_TOKENS },
];
