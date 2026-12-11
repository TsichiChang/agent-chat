import test from "node:test";
import assert from "node:assert/strict";
import { ChatSession } from "../src/lib/chat-session.ts";
import { createHiddenReplyReminder } from "../src/lib/hidden-reply.ts";

function gate() {
  let open!: () => void;
  const wait = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { wait, open };
}
const profile = { model: "fixture", endpoint: "http://localhost/v1" };
function setup() {
  const release = gate();
  const session = new ChatSession(async function* () {
    await release.wait;
    yield { type: "delta", content: "private answer", reasoning: "" };
  });
  const notices: string[] = [];
  const hidden = gate();
  const reminder = createHiddenReplyReminder(
    session,
    () => hidden.wait,
    async (result) => {
      notices.push(result);
    },
  );
  const run = session.send("private question", { profile });
  return { release, run, hidden, reminder, session, notices };
}

test("completion racing window close waits for a successful hide and notifies once", async () => {
  const { release, run, hidden, reminder, notices } = setup();
  const one = reminder.hide(),
    two = reminder.hide();
  release.open();
  await run;
  assert.deepEqual(notices, []);
  hidden.open();
  await Promise.all([one, two]);
  assert.deepEqual(notices, ["complete"]);
});

for (const scenario of [
  "foreground",
  "stopped",
  "disposed",
  "hide failed",
] as const)
  test(`${scenario} request produces no reminder`, async () => {
    const { release, run, hidden, reminder, notices, session } = setup();
    hidden.open();
    if (scenario === "hide failed") {
      const failed = createHiddenReplyReminder(
        session,
        async () => {
          throw new Error("not hidden");
        },
        async () => {
          notices.push("unexpected");
        },
      );
      await assert.rejects(failed.hide(), /not hidden/);
    } else if (scenario !== "foreground") await reminder.hide();
    if (scenario === "disposed") reminder.cancel();
    if (scenario === "stopped") session.stop();
    release.open();
    await run;
    assert.deepEqual(notices, []);
  });

test("hidden regeneration failure reports failure, not the retained successful answer", async () => {
  const release = gate();
  let retry = false;
  const session = new ChatSession(async function* () {
    if (retry) {
      await release.wait;
      throw new Error("private provider detail");
    }
    yield { type: "delta", content: "private answer", reasoning: "" };
  });
  const original = await session.send("private question", { profile });
  retry = true;
  const notices: string[] = [];
  const reminder = createHiddenReplyReminder(
    session,
    async () => {},
    async (result) => {
      notices.push(result);
    },
  );
  const run = session.regenerateLast(original!.id, profile);
  await reminder.hide();
  release.open();
  await run;
  assert.deepEqual(notices, ["error"]);
  assert.equal(session.getSnapshot().turns[0].status, "complete");
});
