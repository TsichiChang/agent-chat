import type { Message } from "./chat-api.ts";
import type { TokenUsage } from "./model.ts";

export type Turn = Readonly<{
  id: string;
  question: string;
  answer: string;
  reasoning: string;
  status: "streaming" | "complete" | "stopped" | "error";
  model: string;
  endpointHost?: string;
  error?: string;
  elapsedMs?: number;
  usage?: TokenUsage;
  estimatedCost?: number;
  regenerationNotice?: string;
  instructions?: string;
}>;

export type SessionStats = Readonly<{
  requests: number;
  reported: number;
  priced: number;
  input: number;
  output: number;
  total: number;
  estimatedCost: number;
  elapsedMs: number;
}>;
export const EMPTY_STATS: SessionStats = {
  requests: 0,
  reported: 0,
  priced: 0,
  input: 0,
  output: 0,
  total: 0,
  estimatedCost: 0,
  elapsedMs: 0,
};

export function recordRequest(stats: SessionStats, turn: Turn): SessionStats {
  return {
    requests: stats.requests + 1,
    reported: stats.reported + (turn.usage ? 1 : 0),
    priced: stats.priced + (turn.estimatedCost === undefined ? 0 : 1),
    input: stats.input + (turn.usage?.input ?? 0),
    output: stats.output + (turn.usage?.output ?? 0),
    total: stats.total + (turn.usage?.total ?? 0),
    estimatedCost: stats.estimatedCost + (turn.estimatedCost ?? 0),
    elapsedMs: stats.elapsedMs + (turn.elapsedMs ?? 0),
  };
}

export function buildMessages(
  systemPrompt: string | undefined,
  history: readonly Turn[],
  current: Pick<Turn, "question" | "instructions">,
): Message[] {
  const messages: Message[] = [];
  const instructions = [systemPrompt?.trim(), current.instructions?.trim()]
    .filter(Boolean)
    .join("\n\n");
  if (instructions) messages.push({ role: "system", content: instructions });
  for (const turn of history) {
    if (turn.status !== "complete") continue;
    messages.push(
      { role: "user", content: turn.question },
      { role: "assistant", content: turn.answer },
    );
  }
  messages.push({ role: "user", content: current.question });
  return messages;
}

export function transcript(turns: readonly Turn[]): string {
  return turns
    .map(
      (turn) =>
        `## You\n\n${turn.question}\n\n## AI (${turn.model})\n\n${turn.answer || "_(No answer)_"}`,
    )
    .join("\n\n---\n\n");
}

function money(value: number): string {
  if (value > 0 && value < 0.000001) return "< $0.000001";
  return `$${value.toFixed(6)}`;
}

export function requestMetrics(turn: Turn): string {
  if (turn.status === "streaming") return "";
  const usage = turn.usage;
  return [
    `**Model:** ${turn.model}${turn.endpointHost ? ` · ${turn.endpointHost}` : ""}`,
    `**Elapsed:** ${((turn.elapsedMs ?? 0) / 1000).toFixed(1)} s`,
    usage
      ? `**Tokens:** ${usage.input.toLocaleString()} input · ${usage.output.toLocaleString()} output · ${usage.total.toLocaleString()} total${usage.cachedInput === undefined ? "" : ` (${usage.cachedInput.toLocaleString()} cached input)`}`
      : "**Tokens:** Not reported by endpoint",
    `**Estimated cost:** ${turn.estimatedCost === undefined ? "Unavailable (requires usage and configured prices)" : money(turn.estimatedCost)}`,
  ].join("\n\n");
}

export function sessionMetrics(stats: SessionStats): string {
  const tokens = stats.reported
    ? `${stats.total.toLocaleString()} (${stats.input.toLocaleString()} input / ${stats.output.toLocaleString()} output)`
    : "Unavailable";
  return `# Session usage\n\n${stats.requests} request attempt(s) · ${(stats.elapsedMs / 1000).toFixed(1)} s total\n\n**Reported tokens:** ${tokens} · ${stats.reported}/${stats.requests} attempts reported usage\n\n**Estimated cost:** ${stats.priced ? money(stats.estimatedCost) : "Unavailable"} · ${stats.priced}/${stats.requests} attempts priced\n\n_Estimates use configured USD prices, not actual invoices. Regenerated and failed requests count toward the session total; missing usage is not treated as free._`;
}

export function turnMarkdown(turn: Turn): string {
  const status = {
    streaming:
      turn.answer || turn.reasoning
        ? "_Generating…_"
        : "_Waiting for response…_",
    complete: "",
    stopped:
      "_Response stopped. Partial output is not included in subsequent context._",
    error: `**Request failed:** ${turn.error ?? "Unknown error"}`,
  }[turn.status];
  return [
    `## You\n\n${turn.question}`,
    `## AI\n\n${turn.answer || (turn.reasoning ? "_Reasoning…_" : "")}`,
    status,
    turn.regenerationNotice ? `**Note:** ${turn.regenerationNotice}` : "",
    turn.reasoning ? `### Reasoning\n\n${turn.reasoning}` : "",
    turn.status === "streaming" ? "" : `---\n\n${requestMetrics(turn)}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}
