import assert from "node:assert/strict";
import { test } from "node:test";
import type { Turn } from "../src/lib/conversation.ts";
import {
  answerMarkdown,
  conversationMarkdown,
  conversationPrimaryAction,
  previewText,
  rowStatus,
} from "../src/lib/chat-presentation.ts";

const turn: Turn = {
  id: "turn",
  question: "A long question that belongs in the navigation",
  context: "Selected source text",
  answer: "**The answer.**\n\n- A useful detail",
  hasReasoning: true,
  status: "complete",
  model: "fixture-model",
  usage: { input: 12, output: 17, total: 29 },
  elapsedMs: 800,
  estimatedCost: { min: 0.001, max: 0.001, source: "configured" },
};

test("the reading pane shows the answer without duplicating input, reasoning or statistics", () => {
  assert.equal(answerMarkdown(turn), turn.answer);
  assert.equal(rowStatus(turn), undefined);
  assert.equal(previewText("  a\n  b  "), "a b");
  assert.equal(previewText("😀😀😀😀", 3), "😀😀…");
});

test("streaming status distinguishes waiting, thinking and responding", () => {
  const waiting = {
    ...turn,
    status: "streaming" as const,
    answer: "",
    hasReasoning: false,
  };
  const thinking = { ...waiting, hasReasoning: true };
  const answering = { ...thinking, answer: "Partial answer" };
  assert.match(answerMarkdown(waiting), /Waiting for response/);
  assert.equal(answerMarkdown(thinking), "_Thinking…_");
  assert.ok(conversationMarkdown([thinking]).endsWith("\n\n_Thinking…_"));
  assert.equal(rowStatus(thinking), "Thinking…");
  assert.equal(rowStatus(answering), "Generating…");
  assert.equal(answerMarkdown(answering), "Partial answer");
});

test("partial responses, regeneration notices and replacement outcomes remain visible", () => {
  const stopped = { ...turn, status: "stopped" as const };
  assert.match(answerMarkdown(stopped), /Stopped.*not included/s);
  assert.equal(rowStatus(stopped), "Stopped");
  const failed = {
    ...turn,
    status: "error" as const,
    error: "Connection lost",
  };
  assert.match(answerMarkdown(failed), /Request failed:.*Connection lost/);
  assert.match(
    answerMarkdown({ ...turn, regenerationNotice: "Previous answer retained" }),
    /Previous answer retained/,
  );
  const rejected = {
    turnId: turn.id,
    status: "not-replaced" as const,
    reason: "Selection changed. No text was replaced.",
  };
  assert.match(
    answerMarkdown(turn, rejected),
    /Not replaced.*Selection changed/s,
  );
  assert.equal(rowStatus(turn, rejected), "Not replaced");
  assert.equal(
    answerMarkdown({ ...turn, id: "another" }, rejected),
    turn.answer,
  );
});

test("Return opens a follow-up after both a quick question and a selection task", () => {
  const state = { running: false, replacing: false };
  assert.equal(
    conversationPrimaryAction({
      ...state,
      latest: { ...turn, context: undefined },
    }),
    "compose",
  );
  assert.equal(
    conversationPrimaryAction({
      ...state,
      latest: { ...turn, instructions: "Summarize the text." },
    }),
    "compose",
  );
});

test("Return still stops, cancels replacement or retries an interrupted request", () => {
  const state = { running: false, replacing: false, latest: turn };
  assert.equal(
    conversationPrimaryAction({
      ...state,
      latest: { ...turn, status: "stopped" },
    }),
    "retry",
  );
  assert.equal(
    conversationPrimaryAction({
      ...state,
      latest: { ...turn, status: "error" },
    }),
    "retry",
  );
  assert.equal(conversationPrimaryAction({ ...state, running: true }), "stop");
  assert.equal(
    conversationPrimaryAction({ ...state, replacing: true }),
    "cancelReplacement",
  );
});

test("the conversation is a chronological reading surface with visually distinct questions and Markdown answers", () => {
  const first = {
    ...turn,
    question: "What is **SSE**?\nSecond line",
    context: undefined,
  };
  const second = {
    ...turn,
    id: "second",
    question: "And WebSockets?",
    answer: "Second answer",
    context: "Original selected text",
  };
  const markdown = conversationMarkdown([first, second]);
  assert.ok(
    markdown.startsWith(
      "> **You** · What is \\*\\*SSE\\*\\*?\n> Second line\n\n",
    ),
  );
  assert.ok(
    markdown.includes(
      first.answer + "\n\n&nbsp;\n\n> **You** · And WebSockets?",
    ),
  );
  assert.ok(markdown.endsWith("_Selected text attached_\n\nSecond answer"));
  assert.ok(!markdown.includes("Original selected text"));
  assert.ok(!markdown.includes("Private reasoning"));
  assert.ok(!markdown.includes("fixture-model"));
});

test("the main window keeps earlier answers below a streaming follow-up", () => {
  const latest: Turn = {
    ...turn,
    id: "next",
    question: "Example?",
    context: undefined,
    answer: "```js\nlet x = 1;",
    status: "streaming",
  };
  const turns = Object.freeze([turn, latest]);
  const markdown = conversationMarkdown(turns, undefined, "newest-first");
  assert.equal(
    markdown,
    `> **You** · Example?\n\n${latest.answer}\n\`\`\`\n\n&nbsp;\n\n${conversationMarkdown([turn])}`,
  );
});

test("an interrupted code fence cannot swallow the next question or the stopped notice", () => {
  const stopped = {
    ...turn,
    answer: "```ts\nconst x = 1;",
    status: "stopped" as const,
  };
  const next = {
    ...turn,
    id: "next",
    question: "Continue?",
    context: undefined,
  };
  const markdown = conversationMarkdown([stopped, next]);
  assert.ok(markdown.includes("```ts\nconst x = 1;\n```\n\n_Stopped."));
  assert.ok(markdown.includes("\n\n&nbsp;\n\n> **You** · Continue?"));
  assert.ok(!markdown.includes("\n---\n"));
  assert.equal(stopped.answer, "```ts\nconst x = 1;");
});
