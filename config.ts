import type { ConfigContribution } from "../registry";
import type { Env } from "../../types";

const num = (v: unknown, d: number): number => Number.isFinite(Number(v)) ? Number(v) : d;

export const demoConfig: ConfigContribution = {
  schema: {
    "greet_back": { type: "bool", desc: "demo_cfg_greet_back" },
    "yesno":      { type: "bool", desc: "demo_cfg_yesno" },
    "factoid":    { type: "bool", desc: "demo_cfg_factoid" },
    "greet_prob":   { type: "float", desc: "demo_cfg_greet_prob" },
    "factoid_prob": { type: "float", desc: "demo_cfg_factoid_prob" },
    "dice_max":     { type: "int", desc: "demo_cfg_dice_max", min: 2, max: 1000000 },
    "joke_style":   { type: "string", desc: "demo_cfg_joke_style", max: 30 },
  },
  groups: {
    "demo_grp_reactions": ["greet_back", "yesno", "factoid"],
    "demo_grp_limits": ["greet_prob", "factoid_prob", "dice_max"],
    "demo_grp_jokes": ["joke_style"],
  },
  presets: {
    "quiet": {
      desc: "demo_preset_quiet",
      config: { random: false, answer_prob: 0, greet_back: false, yesno: false, factoid: false, rag: true },
    },
    "lively": {
      desc: "demo_preset_lively",
      config: { random: true, answer_prob: 0.1, greet_back: true, yesno: true, factoid: true },
    },
  },
  defaults: (env: Env) => {
    const e = env as unknown as Record<string, string | undefined>;
    return {
      greet_back: true, yesno: true, factoid: true,
      greet_prob: num(e.DEMO_GREET_PROB, 0.5),
      factoid_prob: num(e.DEMO_FACTOID_PROB, 0.1),
      dice_max: num(e.DEMO_DICE_MAX, 100),
    };
  },
};

