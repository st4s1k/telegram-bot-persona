import { setPersona } from "../registry";
import { DEMO_WAKE_WORDS, DEMO_ALIASES } from "./texts";
import { demoCommands } from "./commands";
import { demoQuickReplies } from "./quickReplies";
import { demoThrows } from "./randomThrows";
import { demoConfig } from "./config";
import { demoPromptLines, demoInfoLines, demoAdminFlags } from "./state";

setPersona({
  wakeWords: DEMO_WAKE_WORDS,
  usernameAliases: DEMO_ALIASES,
  commands: demoCommands,
  quickReplies: demoQuickReplies,
  randomThrows: demoThrows,
  config: demoConfig,
  buildPromptLines: demoPromptLines,
  infoLines: demoInfoLines,
  adminFlags: demoAdminFlags,
});
