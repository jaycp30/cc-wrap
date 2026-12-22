// Turns raw model ids and tool names into safe display names.
// Both work as allowlists: an id we do not recognise becomes a generic label, because custom
// tool names, MCP servers and Bedrock profile names can identify a client.

export const OTHER_MODEL = "Other model";
export const MCP_TOOLS = "MCP tools";
export const CUSTOM_TOOLS = "Custom tools";

const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type Rule = [RegExp, (m: RegExpMatchArray) => string];

const MODEL_RULES: Rule[] = [
  // claude-opus-5-5, claude-opus-5.5, claude-haiku-4-5-20251001 (the date is not a version)
  [/claude-(opus|sonnet|haiku|fable|mythos)-(\d{1,2})(?:[-.](\d{1,2}))?(?!\d)/, (m) => `${title(m[1])} ${m[2]}${m[3] ? `.${m[3]}` : ""}`],
  // claude-3-5-sonnet-20241022
  [/claude-(\d)(?:-(\d))?-(opus|sonnet|haiku)/, (m) => `${title(m[3])} ${m[1]}${m[2] ? `.${m[2]}` : ""}`],
  [/gpt-oss-(\d+)b/, (m) => `GPT-OSS ${m[1]}B`],
  [/gpt-(\d+(?:\.\d+)?)((?:-(?:sol|terra|luna|codex|mini|nano|max|pro))*)/, (m) => `GPT-${m[1]}${m[2].split("-").filter(Boolean).map((w) => ` ${title(w)}`).join("")}`],
  [/^o(\d)(?:-(mini|pro))?$/, (m) => `o${m[1]}${m[2] ? ` ${m[2]}` : ""}`],
  [/ergo-\d/, () => "Amazon Ergo"],
  [/nova-(?:(\d)-)?(micro|lite|pro|premier)/, (m) => `Nova ${m[1] ? `${m[1]} ` : ""}${title(m[2])}`],
  [/kimi-k(\d+(?:\.\d+)?)/, (m) => `Kimi K${m[1]}`],
  [/deepseek\.v(\d+(?:\.\d+)?)/, (m) => `DeepSeek V${m[1]}`],
  [/glm-(\d+(?:\.\d+)?)/, (m) => `GLM-${m[1]}`],
  [/minimax-m(\d+(?:\.\d+)?)/, (m) => `MiniMax M${m[1]}`],
  [/qwen(\d+(?:\.\d+)?)/, (m) => `Qwen${m[1]}`],
  [/grok-(\d+(?:\.\d+)?)/, (m) => `Grok ${m[1]}`],
  [/gemma-(\d+)/, (m) => `Gemma ${m[1]}`],
  [/llama-?(\d+(?:\.\d+)?)/, (m) => `Llama ${m[1]}`],
  [/nemotron/, () => "Nemotron"],
  [/devstral/, () => "Devstral"],
  [/magistral/, () => "Magistral"],
  [/mistral-/, () => "Mistral"],
  [/mimo-/, () => "MiMo"],
];

/** Returns null for entries that are not a model the user chose, such as routers and embeddings. */
export function modelName(raw: string): string | null {
  const id = raw.toLowerCase();
  if (!id || id === "auto" || id === "<synthetic>" || id.includes("auto-review") || id.includes("embed")) return null;
  for (const [pattern, format] of MODEL_RULES) {
    const m = id.match(pattern);
    if (m) return format(m);
  }
  return OTHER_MODEL;
}

// Tools that ship with Claude Code. Anything else is grouped under a generic label.
const BUILT_IN_TOOLS = new Set([
  "Agent", "Artifact", "AskUserQuestion", "Bash", "Edit", "EnterPlanMode", "ExitPlanMode", "Glob", "Grep",
  "LS", "LSP", "Monitor", "MultiEdit", "NotebookEdit", "Read", "SendMessage", "Skill", "Task", "TaskCreate",
  "TaskUpdate", "TodoWrite", "ToolSearch", "WebFetch", "WebSearch", "Workflow", "Write",
]);

export function toolName(raw: string): string {
  if (raw.startsWith("mcp__")) return MCP_TOOLS;
  return BUILT_IN_TOOLS.has(raw) ? raw : CUSTOM_TOOLS;
}

/** True if the text is exactly something modelName or toolName could have produced. */
export function isKnownName(text: string): boolean {
  if (text === OTHER_MODEL || text === MCP_TOOLS || text === CUSTOM_TOOLS || BUILT_IN_TOOLS.has(text)) return true;
  return /^(Opus|Sonnet|Haiku|Fable|Mythos) \d{1,2}(\.\d{1,2})?$/.test(text)
    || /^GPT-(OSS \d+B|\d+(\.\d+)?( (Sol|Terra|Luna|Codex|Mini|Nano|Max|Pro))*)$/.test(text)
    || /^o\d( mini| pro)?$/.test(text)
    || /^(Amazon Ergo|Nemotron|Devstral|Magistral|Mistral|MiMo)$/.test(text)
    || /^Nova (\d )?(Micro|Lite|Pro|Premier)$/.test(text)
    || /^(Kimi K|DeepSeek V|GLM-|MiniMax M|Qwen|Grok |Gemma |Llama )\d+(\.\d+)?$/.test(text);
}
