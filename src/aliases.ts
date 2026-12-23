// The client-name guardrail. Three layers, so one mistake is not enough to leak a name:
//   1. AliasBook   decides which label a project gets. Unknown projects become "Project N".
//   2. assertStatsSafe   allowlist: every string in stats.json must be a date, a known name or a label.
//   3. assertNoLeaks     denylist: no real name may appear in text we are about to export.

import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve, sep } from "node:path";
import { isKnownName } from "./names.ts";
import type { Stats } from "./types.ts";

export interface AliasEntry {
  /** The label people will see, such as "client-xyz". */
  alias: string;
  /** Any project inside these folders gets the alias. */
  folders?: string[];
  /** Real names that must never appear in an export. */
  names?: string[];
  /** Set for names that are also ordinary words, so "Summit" is blocked but "summit" is not. */
  caseSensitive?: boolean;
}

export interface AliasConfig {
  aliases: AliasEntry[];
  /** Extra git author emails that are yours, besides the ones in your git config. */
  myEmails?: string[];
  /** Skills, MCP servers and sub-agents you agree to show, as real name to label. Others appear as "Private skill 1". */
  showNames?: Record<string, string>;
}

export interface Term {
  text: string;
  caseSensitive: boolean;
}

export const DEFAULT_ALIAS_PATH = join(homedir(), ".config", "cc-wrap", "aliases.json");

const LABEL = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,39}$/;
const expandHome = (p: string) => resolve(p.startsWith("~") ? join(homedir(), p.slice(1)) : p);

export function loadAliasConfig(path: string): AliasConfig {
  if (!existsSync(path)) return { aliases: [] };
  let config: AliasConfig;
  try {
    config = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    // A broken alias file must stop the run. Carrying on would export without protection.
    throw new Error(`The alias file ${path} is not valid JSON: ${(error as Error).message}`);
  }
  if (!Array.isArray(config.aliases)) throw new Error(`The alias file ${path} needs an "aliases" list.`);
  return config;
}

function termPattern(term: Term): RegExp {
  const escaped = term.text.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/[\s_-]+/g, "[\\s_-]*");
  // Whole words only, so a two-letter client name does not match inside other words.
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, term.caseSensitive ? "u" : "iu");
}

export function findLeaks(text: string, terms: Term[]): string[] {
  return terms.filter((t) => termPattern(t).test(text)).map((t) => t.text);
}

export function assertNoLeaks(what: string, text: string, terms: Term[]): void {
  const leaks = findLeaks(text, terms);
  if (leaks.length > 0) throw new Error(`Export stopped: ${what} contains a protected name (${leaks.join(", ")}).`);
}

export class AliasBook {
  readonly terms: Term[];
  readonly labels: Set<string>;
  private readonly shown: Map<string, string>;
  private readonly rules: { alias: string; folders: string[]; terms: Term[] }[];

  constructor(config: AliasConfig) {
    this.rules = config.aliases.map((entry) => {
      if (!LABEL.test(entry.alias ?? "")) throw new Error(`"${entry.alias}" is not a usable alias. Use up to 40 letters, digits, spaces, dots or dashes.`);
      const folders = (entry.folders ?? []).map(expandHome);
      const caseSensitive = entry.caseSensitive ?? false;
      const names = new Set([...(entry.names ?? []), ...folders.map((f) => basename(f))].filter((n) => n.trim()));
      if (names.size === 0) throw new Error(`The alias "${entry.alias}" needs at least one folder or name.`);
      return { alias: entry.alias, folders, terms: [...names].map((text) => ({ text, caseSensitive })) };
    });
    // An entry that maps a name to itself is the user choosing to show it, so it is not protected.
    this.terms = this.rules.flatMap((r) => r.terms.filter((t) => t.text !== r.alias));
    this.shown = new Map(Object.entries(config.showNames ?? {}));
    for (const label of this.shown.values()) {
      if (typeof label !== "string" || !LABEL.test(label)) throw new Error(`"${label}" in "showNames" is not a usable label. Use up to 40 letters, digits, spaces, dots or dashes.`);
    }
    this.labels = new Set([...this.rules.map((r) => r.alias), ...this.shown.values()]);
    for (const label of this.labels) assertNoLeaks(`the alias "${label}"`, label, this.terms);
  }

  /** The label the user chose for a skill, MCP server or sub-agent, or null if they have not agreed to show it. */
  shownName(id: string): string | null {
    return this.shown.get(id) ?? null;
  }

  /** The alias for a project folder, or null if nothing matches. The most specific folder wins. */
  aliasFor(projectPath: string): string | null {
    let best: { alias: string; length: number } | null = null;
    for (const rule of this.rules) {
      for (const folder of rule.folders) {
        if ((projectPath === folder || projectPath.startsWith(folder + sep)) && folder.length > (best?.length ?? 0)) {
          best = { alias: rule.alias, length: folder.length };
        }
      }
    }
    if (best) return best.alias;
    return this.rules.find((r) => findLeaks(projectPath, r.terms).length > 0)?.alias ?? null;
  }
}

const DATE_OR_MONTH = /^\d{4}-\d{2}(-\d{2})?$/;
const SOURCES = new Set(["Codex", "opencode", "Kiro", "Bedrock"]);

/** Fails if stats contain any string that is not on the allowlist. */
export function assertStatsSafe(stats: Stats, book: AliasBook): void {
  const visit = (value: unknown, path: string): void => {
    if (typeof value === "string") {
      const ok = DATE_OR_MONTH.test(value) || SOURCES.has(value) || isKnownName(value)
        || /^(Project|Private skill|Private MCP|Private sub-agent) \d+$/.test(value) || book.labels.has(value);
      // The value is left out of the message on purpose: it may be the name we are protecting.
      if (!ok) throw new Error(`Export stopped: unexpected text at ${path} in the stats.`);
    } else if (Array.isArray(value)) {
      value.forEach((v, i) => visit(v, `${path}[${i}]`));
    } else if (value && typeof value === "object") {
      for (const [k, v] of Object.entries(value)) visit(v, `${path}.${k}`);
    }
  };
  visit(stats, "stats");
  assertNoLeaks("the stats", JSON.stringify(stats), book.terms);
}
