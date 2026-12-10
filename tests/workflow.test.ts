import assert from "node:assert/strict";
import { test } from "node:test";
import { BUILTIN_TEMPLATES } from "../src/lib/settings.ts";
import { messageText, type Turn } from "../src/lib/conversation.ts";
import {
  askSelectedStart,
  chatStart,
  templateStart,
  requiresEndpointConfirmation,
  replacementAfterRegeneration,
  type ReplacementOutcome,
} from "../src/lib/workflow.ts";

test("launch queries auto-submit only when meaningful", () => {
  assert.deepEqual(chatStart("  ask this  "), { question: "ask this" });
  assert.deepEqual(chatStart("  "), { question: undefined });
});

test("Ask Selected does not silently send a bare query when selection is missing", () => {
  const missing = askSelectedStart("Explain", undefined);
  assert.equal(missing.question, undefined);
  assert.equal(missing.initialDraft, "Explain");
  assert.match(missing.notice ?? "", /No selected text/);
  const selected = askSelectedStart("Explain", { text: "  original\n" });
  assert.equal(selected.question, "Explain");
  assert.equal(selected.context, "  original\n");
  assert.equal(
    askSelectedStart(undefined, { text: "Original" }).question,
    undefined,
  );
});

test("selected text preserves its original whitespace in the user question", () => {
  assert.equal(
    messageText({ question: "Explain", context: "  selected\ntext\n" }),
    "Explain\n\nSelected text:\n  selected\ntext\n",
  );
  assert.equal(messageText({ question: "Explain" }), "Explain");
});

test("quick templates preserve source text and support manual input, language, and assigned profiles", () => {
  const template = {
    ...BUILTIN_TEMPLATES.find((item) => item.id === "translate")!,
    profileId: "translation-model",
  };
  const plan = templateStart(template, "中文", { text: " Source\n" });
  assert.equal(plan.question, " Source\n");
  assert.match(plan.instructions ?? "", /中文/);
  assert.equal(plan.profileId, "translation-model");
  const manual = templateStart(template, "", undefined);
  assert.equal(manual.question, undefined);
  assert.match(manual.instructions ?? "", /English/);
  assert.match(manual.notice ?? "", /No selected text/);
});

const savedTurn: Turn = {
  id: "original",
  question: "Summarize this",
  context: "Synthetic selected text",
  answer: "",
  hasReasoning: false,
  status: "error",
  model: "fixture",
};

test("switching endpoints requires consent even when the first request failed or stopped", () => {
  const from = "https://first.example/v1";
  const to = "https://second.example/v1";
  assert.equal(requiresEndpointConfirmation([], from, to), false);
  for (const status of ["complete", "error", "stopped", "streaming"] as const) {
    assert.equal(
      requiresEndpointConfirmation([{ ...savedTurn, status }], from, to),
      true,
    );
    assert.equal(
      requiresEndpointConfirmation(
        [{ ...savedTurn, status }],
        from,
        `${from}/chat/completions`,
      ),
      false,
    );
  }
});

test("retrying a replacement preserves explicit paste status and never grants new automatic paste permission", () => {
  const previous: ReplacementOutcome = {
    turnId: savedTurn.id,
    status: "not-replaced",
    reason: "Generation failed",
  };
  const regenerated: Turn = {
    ...savedTurn,
    id: "retry",
    status: "complete",
    answer: "New summary",
  };
  const next = replacementAfterRegeneration(
    previous,
    savedTurn.id,
    regenerated,
    regenerated.id,
  );
  assert.equal(next?.turnId, regenerated.id);
  assert.equal(next?.status, "not-replaced");
  assert.match(
    next?.status === "not-replaced" ? next.reason : "",
    /Use Paste Response/,
  );
  assert.deepEqual(
    replacementAfterRegeneration(
      previous,
      savedTurn.id,
      { ...regenerated, status: "error" },
      savedTurn.id,
    ),
    previous,
  );
  const alreadyReplaced: ReplacementOutcome = {
    turnId: savedTurn.id,
    status: "replaced",
  };
  assert.equal(
    replacementAfterRegeneration(
      alreadyReplaced,
      savedTurn.id,
      regenerated,
      regenerated.id,
    )?.status,
    "not-replaced",
  );
  assert.equal(
    replacementAfterRegeneration(
      previous,
      "other-turn",
      regenerated,
      regenerated.id,
    ),
    previous,
  );
  assert.equal(
    replacementAfterRegeneration(
      undefined,
      savedTurn.id,
      regenerated,
      regenerated.id,
    ),
    undefined,
  );
});
