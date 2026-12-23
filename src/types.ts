// Exported, so no transcript text, paths or real project names.

export type GuestSource = "Codex" | "opencode" | "Kiro" | "Bedrock";

export interface ModelUse {
  name: string;
  days: number;
  replies: number;
}

export interface GuestUse {
  name: string;
  days: number;
  sources: GuestSource[];
}

export interface MonthStats {
  month: string;
  activeDays: number;
  replies: number;
  outputTokens: number;
  models: ModelUse[];
  guests: GuestUse[];
}

export interface Stats {
  schemaVersion: 2;
  year: number;
  period: { from: string; to: string };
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
    projects: number;
    pullRequests: number;
    subagents: number;
    commitsWithClaude: number | null;
  };
  months: MonthStats[];
  busiestDay: { date: string; replies: number } | null;
  hours: number[];
  tools: { name: string; uses: number }[];
  skills: { name: string; uses: number }[];
  mcpServers: { name: string; uses: number }[];
  subagents: { name: string; uses: number }[];
  projects: { label: string; days: number; replies: number }[];
}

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
  commitRuns: { from: string; to: string }[];
  badLines: number;
}

export interface GuestRow {
  source: GuestSource;
  model: string;
  day: string;
  uses: number;
}
