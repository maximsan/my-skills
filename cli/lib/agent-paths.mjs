// @ts-check
// Where each agent reads its instructions, skills and settings in the home folder. Claude Code's paths and the shared
// skills folder are used on every system, and the others on a Mac only.
//
// Claude Code's settings file is in machine-setup/claude-settings.mjs, beside the code that edits it.

import { join } from "node:path";

/**
 * One agent's place for its global instructions.
 * @typedef {{ agent: string, path: string }} InstructionPlace
 */

/**
 * @typedef {object} AgentPaths
 * @property {InstructionPlace} claudeInstructions Claude Code's CLAUDE.md
 * @property {InstructionPlace} codexInstructions Codex's AGENTS.md
 * @property {InstructionPlace} openCodeInstructions OpenCode's AGENTS.md
 * @property {string} codexConfig Codex's settings file
 * @property {string} sharedSkills the skills folder Codex and OpenCode read, where package skills are installed too
 * @property {string} skillLockFile the installer's own record of the package skills it installed
 * @property {string} claudeSkills the skills folder Claude Code reads
 */

/**
 * Every place the agents read in the home folder.
 * @param {string} homeDirectory your home folder
 * @returns {AgentPaths} the full paths
 */
export const agentPaths = (homeDirectory) => ({
  claudeInstructions: { agent: "Claude Code", path: join(homeDirectory, ".claude", "CLAUDE.md") },
  codexInstructions: { agent: "Codex", path: join(homeDirectory, ".codex", "AGENTS.md") },
  openCodeInstructions: { agent: "OpenCode", path: join(homeDirectory, ".config", "opencode", "AGENTS.md") },
  codexConfig: join(homeDirectory, ".codex", "config.toml"),
  sharedSkills: join(homeDirectory, ".agents", "skills"),
  skillLockFile: join(homeDirectory, ".agents", ".skill-lock.json"),
  claudeSkills: join(homeDirectory, ".claude", "skills"),
});
