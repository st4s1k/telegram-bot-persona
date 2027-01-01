import type { Ctx } from "../../types";
import type { PersonaStateField } from "../registry";
import { t, tList } from "../../i18n";

export const demoStateSchema: Record<string, PersonaStateField> = {
  energy: { type: "int", default: 2, min: 0, max: 5 },
};

export function energyLevel(ctx: Ctx): number {
  return Number(ctx.chatData.personaState.energy) || 0;
}

export function demoPromptLines(ctx: Ctx): string[] {
  const flavor = tList(ctx.cfg.lang, "demo_energy_flavor")[energyLevel(ctx)] || "";
  return flavor ? [t(ctx.cfg.lang, "demo_mood_line", flavor)] : [];
}

export function demoInfoLines(ctx: Ctx): string[] {
  return [t(ctx.cfg.lang, "demo_info_energy", energyLevel(ctx))];
}

export function demoAdminFlags(state: Record<string, unknown>): string {
  const e = Number(state.energy) || 0;
  return e !== 2 ? `⚡${e}` : "";
}
