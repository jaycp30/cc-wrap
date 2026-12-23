// The shape of stats.json. This is the only file the container and the caption model ever see,
// so it must never contain text copied from a transcript, a path, or a real project name.

export type GuestSource = "Codex" | "opencode" | "Kiro" | "Bedrock";

export interface ModelUse {
  name: string;
  /** Local calendar days on which the model answered at least once. */
  days: number;
  replies: number;
}

export interface GuestUse {
  name: string;
  days: number;
  sources: GuestSource[];
}

export interface MonthStats {
  /** YYYY-MM in the user's time zone. */
  month: string;
  activeDays: number;
  replies: number;
  outputTokens: number;
  /** Claude Code models, most days used first. The first one leads the month. */
  models: ModelUse[];
  /** Models used in other tools. Kept separate because the tools log different things. */
  guests: GuestUse[];
}

export interface Stats {
  schemaVersion: 2;
  year: number;
  period: { from: string; to: string };
  /** Set when the earliest days came from Claude Code's summary file, which has no reply or token detail. */
  detailSince: string | null;
  totals: {
    activeDays: number;
    longestStreak: number;
    sessions: number;
    replies: number;
    outputTokens: number;
    inputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
    /** Repositories and aliased clients. Plain folders are not counted. */
    projects: number;
    pullRequests: number;
    /** Helpers that Claude started inside a session. Launches that failed to start are left out. */
    subagents: number;
    /** null when no git repository could be read. */
    commitsWithClaude: number | null;
  };
  months: MonthStats[];
  busiestDay: { date: string; replies: number } | null;
  /** Replies per local hour, index 0 to 23. */
  hours: number[];
  tools: { name: string; uses: number }[];
  /** Ten most used skills, whether typed as /name or chosen by Claude. */
  skills: { name: string; uses: number }[];
  /** Ten most called MCP servers, without the ones built into Claude's own apps. */
  mcpServers: { name: string; uses: number }[];
  /** Ten most used kinds of sub-agent. */
  subagents: { name: string; uses: number }[];
  projects: { label: string; days: number; replies: number }[];
}

/** One assistant reply, after streaming fragments are merged. */
export interface Reply {
  key: string;
  ts: string;
  model: string;
  sessionId: string;
  cwd: string;
  output: number;
  input: number;
  cacheRead: number;
  cacheWrite: number;
}

export interface FileScan {
  replies: Reply[];
  tools: { id: string; name: string; ts: string }[];
  skills: { id: string; name: string; ts: string }[];
  subagents: { id: string; name: string; ts: string }[];
  prs: { url: string; ts: string }[];
  /** When Claude ran "git commit", from the call to its result. */
  commitRuns: { from: string; to: string }[];
  badLines: number;
}

/** One model used on one day in a tool other than Claude Code. */
export interface GuestRow {
  source: GuestSource;
  model: string;
  day: string;
  uses: number;
}
