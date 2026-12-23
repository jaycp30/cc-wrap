import assert from "node:assert/strict";
import { test } from "node:test";
import { isKnownName, mcpServerId, modelName, publicMcp, publicSkill, skillId, toolName } from "../src/names.ts";

const cases: [string, string | null][] = [
  ["claude-opus-5-6", "Opus 5.6"], ["claude-opus-5.5", "Opus 5.5"], ["claude-opus-5", "Opus 5"],
  ["claude-haiku-4-5-20251001", "Haiku 4.5"], ["claude-opus-4-20250514", "Opus 4"], ["claude-3-5-sonnet-20241022", "Sonnet 3.5"],
  ["jp.anthropic.claude-sonnet-4-5-20250929-v1:0", "Sonnet 4.5"], ["global.anthropic.claude-opus-4-6-v1", "Opus 4.6"],
  ["gpt-5.6-sol", "GPT-5.6 Sol"], ["gpt-5.1-codex-max", "GPT-5.1 Codex Max"], ["openai.gpt-oss-120b-1:0", "GPT-OSS 120B"], ["o4-mini", "o4 mini"],
  ["global.amazon.ergo-1.0", "Amazon Ergo"], ["jp.amazon.nova-2-lite-v1:0", "Nova 2 Lite"], ["apac.amazon.nova-pro-v1:0", "Nova Pro"],
  ["moonshotai.kimi-k2.5", "Kimi K2.5"], ["deepseek.v3.2", "DeepSeek V3.2"], ["deepseek.v3-v1:0", "DeepSeek V3"], ["zai.glm-4.7-flash", "GLM-4.7"],
  ["mistral.devstral-2-123b", "Devstral"], ["mistral.mistral-large-3-675b-instruct", "Mistral"], ["nvidia.nemotron-super-3-120b", "Nemotron"],
  ["auto", null], ["codex-auto-review", null], ["amazon.titan-embed-text-v2:0", null], ["some-client-model", "Other model"],
];

for (const [raw, expected] of cases) {
  test(`model ${raw}`, () => {
    assert.equal(modelName(raw), expected);
    if (expected) assert.ok(isKnownName(expected), `${expected} must pass the allowlist`);
  });
}

test("only built-in tool names are shown", () => {
  assert.equal(toolName("Bash"), "Bash");
  assert.equal(toolName("mcp__client__query"), "MCP tools");
  assert.equal(toolName("ClientTool"), "Custom tools");
  assert.equal(isKnownName("Bash for Acme"), false);
});

test("MCP servers are found inside tool names, and the app's own are left out", () => {
  assert.equal(mcpServerId("mcp__context7__query-docs"), "context7");
  assert.equal(mcpServerId("mcp__plugin_pdf-viewer_pdf__open"), "pdf");
  for (const own of ["Bash", "mcp__ccd_turn__update_plan", "mcp__Claude_Browser__navigate", "mcp__terminal__read_terminal"]) assert.equal(mcpServerId(own), null);
});

test("only public skill and MCP names are shown without asking", () => {
  assert.equal(publicSkill(skillId("anthropic-skills:docx")), "docx");
  assert.equal(publicSkill("acme-invoices"), null);
  assert.equal(publicMcp("AWS_API_MCP_Server"), "AWS API");
  for (const id of ["acme-crm", "constructor"]) assert.equal(publicMcp(id), null);
  assert.ok(isKnownName("docx") && isKnownName("GitHub") && !isKnownName("acme-crm"));
});
