// Optional: models called on Amazon Bedrock, from CloudWatch. Off unless a region is given, because
// it needs AWS credentials, covers the whole account, and CloudWatch bills a tiny amount per metric.

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { LocalTime } from "../clock.ts";
import type { GuestRow } from "../types.ts";

const run = promisify(execFile);

async function aws(region: string, ...args: string[]): Promise<any> {
  const { stdout } = await run("aws", [...args, "--region", region, "--output", "json"], { timeout: 60_000, maxBuffer: 64 * 1024 * 1024 });
  return JSON.parse(stdout);
}

export async function readBedrock(region: string, from: string, to: string, clock: (instant: string) => LocalTime): Promise<GuestRow[]> {
  const [models, profiles] = await Promise.all([
    aws(region, "bedrock", "list-foundation-models"),
    aws(region, "bedrock", "list-inference-profiles"),
  ]);
  // Ask for every id by name. CloudWatch's own search leaves out metrics idle for two weeks.
  const ids = [...new Set<string>([
    ...models.modelSummaries.map((m: any) => m.modelId),
    ...profiles.inferenceProfileSummaries.map((p: any) => p.inferenceProfileId),
  ])];

  const batches: string[][] = [];
  for (let i = 0; i < ids.length; i += 100) batches.push(ids.slice(i, i + 100));
  const results = await Promise.all(batches.map((batch) => aws(region, "cloudwatch", "get-metric-data",
    "--start-time", `${from}T00:00:00Z`, "--end-time", `${to}T23:59:59Z`,
    "--metric-data-queries", JSON.stringify(batch.map((id, i) => ({
      Id: `m${i}`, Label: id,
      MetricStat: {
        Metric: { Namespace: "AWS/Bedrock", MetricName: "Invocations", Dimensions: [{ Name: "ModelId", Value: id }] },
        Period: 3600, Stat: "Sum",
      },
    }))))));

  return results.flatMap((r) => r.MetricDataResults).flatMap((metric: any) =>
    metric.Timestamps.map((at: string, i: number): GuestRow => ({
      source: "Bedrock", model: metric.Label, day: clock(at).day, uses: metric.Values[i],
    })));
}
