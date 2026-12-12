import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  fetchModelCatalog,
  providerConnection,
  providerPresets,
} from "../src/lib/model-catalog.ts";

const legacy = {
  endpoint: "https://proxy.example/v1/chat/completions",
  model: "my-model",
};

test("Automatic keeps existing connection preferences and starts a new installation on DeepSeek", () => {
  assert.deepEqual(providerConnection({}), {
    name: "DeepSeek",
    endpoint: "https://api.deepseek.com/v1",
    model: "deepseek-flash",
  });
  assert.deepEqual(providerConnection(legacy), { name: "Custom", ...legacy });
  assert.equal(
    providerConnection({ endpoint: legacy.endpoint }).model,
    "deepseek-flash",
  );
});

test("the Raycast provider choices resolve to the same presets as the profile editor", () => {
  const manifest = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  );
  const preference = manifest.preferences.find(
    (item: { name: string }) => item.name === "provider",
  );
  assert.equal(preference.default, "automatic");
  assert.deepEqual(
    preference.data.map((item: { value: string }) => item.value),
    ["automatic", ...providerPresets.map((preset) => preset.id), "custom"],
  );
  for (const { id, ...connection } of providerPresets) {
    assert.deepEqual(
      providerConnection({
        provider: id,
        endpoint: legacy.endpoint,
        model: "  ",
      }),
      connection,
    );
    assert.equal(
      providerConnection({ provider: id, model: " custom-model " }).model,
      "custom-model",
    );
  }
});

test("Custom requires an explicit destination and model", () => {
  assert.deepEqual(providerConnection({ provider: "custom", ...legacy }), {
    name: "Custom",
    ...legacy,
  });
  assert.throws(
    () => providerConnection({ provider: "custom", model: legacy.model }),
    /Custom API Endpoint/,
  );
  assert.throws(
    () => providerConnection({ provider: "custom", endpoint: legacy.endpoint }),
    /Model ID/,
  );
  assert.throws(
    () =>
      providerConnection({
        provider: "custom",
        endpoint: "invalid",
        model: legacy.model,
      }),
    /valid HTTP/,
  );
});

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
