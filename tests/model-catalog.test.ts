import test from "node:test";
import assert from "node:assert/strict";
import {
  fetchModelCatalog,
  providerPresets,
} from "../src/lib/model-catalog.ts";

for (const input of [
  ...providerPresets.map((p) => p.endpoint),
  "https://proxy.example/r/chat/completions?version=1",
]) {
  test(`discovers unique sorted models from ${input}`, async () => {
    const result = await fetchModelCatalog(
      input,
      undefined,
      new AbortController().signal,
      async (url, options) => {
        const expected = new URL(input);
        expected.pathname =
          expected.pathname.replace(/\/chat\/completions$/, "") + "/models";
        assert.equal(String(url), expected.href);
        assert.equal(new Headers(options?.headers).has("Authorization"), false);
        assert.equal(options?.redirect, "error");
        return Response.json({
          data: [{ id: "b" }, {}, { id: "a" }, { id: "a" }],
        });
      },
    );
    assert.deepEqual(result, ["a", "b"]);
  });
}

test("uses a supplied credential only on the catalog request and doesn't surface provider error bodies", async () => {
  await assert.rejects(
    fetchModelCatalog(
      "https://example.test/v1",
      "fixture",
      new AbortController().signal,
      async (_, options) => {
        assert.equal(
          new Headers(options?.headers).get("Authorization"),
          "Bearer fixture",
        );
        assert.equal(options?.redirect, "error");
        return new Response("sensitive diagnostic", { status: 401 });
      },
    ),
    { message: "Model list unavailable (HTTP 401)." },
  );
});

test("distinguishes unsupported catalog shape from a valid empty catalog", async () => {
  const list = (body: unknown) =>
    fetchModelCatalog(
      "http://localhost:11434/v1",
      undefined,
      new AbortController().signal,
      async () => Response.json(body),
    );
  await assert.rejects(list({ models: [] }), /model list/);
  assert.deepEqual(await list({ data: [] }), []);
});
