import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type ChatConfig,
  type Profile,
  DEFAULT_MODEL,
  PREFERENCES_PROFILE_ID,
  editedApiKey,
  estimateCost,
  modelId,
  parseOptions,
  requestParameters,
} from "../src/lib/model.ts";
import {
  type Settings,
  credentialBinding,
  commandProfileId,
  workflowModes,
  decodeSettings,
  EMPTY_SETTINGS,
  removeProfile,
  credentialBindingAction,
  resolvePreferences,
  resolveTemplates,
  templateInstructions,
  upsert,
} from "../src/lib/settings.ts";

const official: ChatConfig = {
  endpoint: "https://api.deepseek.com/v1",
  model: "deepseek-chat",
};
const profile: Profile = {
  id: "local",
  name: "Local",
  endpoint: "http://localhost:11434/v1",
  model: "my-model",
  apiKey: "local-test-key",
};

test("command overrides are independent, persistent, and take precedence over template and extension defaults", () => {
  const template = {
    id: "translate",
    name: "Translate",
    prompt: "Translate.",
    profileId: profile.id,
  };
  const legacy = {
    ...EMPTY_SETTINGS,
    profiles: [profile],
    templates: [template],
  };
  for (const mode of workflowModes) {
    const state = decodeSettings(
      JSON.stringify({ ...legacy, commandModels: { [mode]: "default" } }),
    );
    assert.equal(commandProfileId(state, mode, template), "default");
    assert.equal(commandProfileId(legacy, mode, template), profile.id);
    assert.equal(commandProfileId(legacy, mode), "default");
  }
  const state = decodeSettings(
    JSON.stringify({
      ...legacy,
      templates: [],
      commandModels: { chat: profile.id },
    }),
  );
  assert.equal(commandProfileId(state, "chat"), profile.id);
  assert.equal(commandProfileId(state, "ask-selected"), "default");
  assert.throws(() => removeProfile(state, profile.id), /Command Defaults/);
  assert.throws(
    () => decodeSettings(JSON.stringify({ ...state, profiles: [] })),
    /missing profile/,
  );
});

test("a saved default provider starts every command and can be changed back to Extension Preferences", () => {
  const settings = decodeSettings(
    JSON.stringify({
      ...EMPTY_SETTINGS,
      profiles: [profile],
      defaultProfileId: profile.id,
    }),
  );
  const pinned = {
    id: "translate",
    name: "Translate",
    prompt: "Translate.",
    profileId: PREFERENCES_PROFILE_ID,
  };
  for (const mode of workflowModes) {
    assert.equal(commandProfileId(settings, mode), profile.id);
    assert.equal(
      commandProfileId(settings, mode, pinned),
      PREFERENCES_PROFILE_ID,
    );
    assert.equal(
      commandProfileId(
        { ...settings, commandModels: { [mode]: profile.id } },
        mode,
        pinned,
      ),
      profile.id,
    );
  }
  assert.throws(() => removeProfile(settings, profile.id), /Default Provider/);
  assert.throws(
    () => decodeSettings(JSON.stringify({ ...settings, profiles: [] })),
    /default provider.*missing profile/,
  );
  const restored = decodeSettings(
    JSON.stringify({ ...settings, defaultProfileId: PREFERENCES_PROFILE_ID }),
  );
  assert.equal(commandProfileId(restored, "chat"), PREFERENCES_PROFILE_ID);
  assert.deepEqual(removeProfile(restored, profile.id).profiles, []);
});

test("advanced native options survive a settings round trip and can be edited independently of the key", () => {
  assert.equal(resolvePreferences(EMPTY_SETTINGS, {}).settings, EMPTY_SETTINGS);
  const legacy = resolvePreferences(EMPTY_SETTINGS, {
    ...official,
    apiKey: "test-only",
    temperature: "0",
    inputPrice: "0",
    includeUsage: false,
  });
  const stored = JSON.stringify(legacy.settings);
  assert.ok(!stored.includes("test-only"));
  const restored = decodeSettings(stored);
  const native = resolvePreferences(restored, official).preferenceProfile!;
  assert.equal(native.parameters?.temperature, 0);
  assert.equal(native.pricing?.inputPerMillion, 0);
  assert.equal(native.includeUsage, false);
  const edited = resolvePreferences(
    { ...restored, preferenceOptions: parseOptions({ includeUsage: true }) },
    { ...official, temperature: "0" },
  );
  assert.equal(edited.preferenceProfile?.parameters?.temperature, undefined);
  assert.equal(edited.preferenceProfile?.includeUsage, true);
  assert.throws(
    () =>
      decodeSettings(
        JSON.stringify({
          ...restored,
          preferenceOptions: { pricing: { outputPerMillion: -1 } },
        }),
      ),
    /prices/,
  );
});

test("changing the preferences provider with the same key blocks only that destination", () => {
  const saved = {
    ...EMPTY_SETTINGS,
    profiles: [profile],
    defaultProfileId: profile.id,
  };
  const original = resolvePreferences(saved, {
    provider: "deepseek",
    apiKey: "test-key",
  });
  const switched = resolvePreferences(original.settings, {
    provider: "openai",
    apiKey: "test-key",
  });
  assert.equal(switched.credentialWarning, true);
  assert.deepEqual(switched.profiles, [profile]);
  assert.equal(commandProfileId(switched.settings, "chat"), profile.id);
  const newKey = resolvePreferences(switched.settings, {
    provider: "openai",
    apiKey: "other-key",
  });
  assert.equal(newKey.credentialWarning, false);
  assert.equal(newKey.profiles[0].endpoint, "https://api.openai.com/v1");
  assert.equal(newKey.profiles[0].apiKey, "other-key");
  const incomplete = resolvePreferences(saved, { provider: "custom" });
  assert.match(incomplete.preferenceError!, /Custom API Endpoint/);
  assert.deepEqual(incomplete.profiles, [profile]);
});

test("migrates retired DeepSeek models only on the official endpoint", () => {
  assert.equal(modelId(official), DEFAULT_MODEL);
  assert.deepEqual(requestParameters(official), {
    thinking: { type: "disabled" },
  });
  const reasoner = { ...official, model: "deepseek-reasoner" };
  assert.equal(modelId(reasoner), DEFAULT_MODEL);
  assert.deepEqual(requestParameters(reasoner), {
    thinking: { type: "enabled" },
  });
  assert.deepEqual(
    requestParameters({ ...reasoner, parameters: { thinking: "disabled" } }),
    { thinking: { type: "disabled" } },
  );
  for (const endpoint of [
    "https://proxy.example/v1",
    "https://api.deepseek.com.example/v1",
    "http://api.deepseek.com/v1",
    "https://api.deepseek.com/proxy/v1",
  ]) {
    const config = {
      ...official,
      endpoint,
      parameters: { thinking: "enabled" as const },
    };
    assert.equal(modelId(config), "deepseek-chat");
    assert.deepEqual(requestParameters(config), {});
  }
});

test("maps only configured model parameters, preserves zero, and validates ranges", () => {
  const config = {
    ...profile,
    ...parseOptions({
      temperature: "0",
      topP: "0.5",
      maxCompletionTokens: "512",
      frequencyPenalty: "-1",
      presencePenalty: "0",
      includeUsage: true,
    }),
  };
  assert.deepEqual(requestParameters(config), {
    temperature: 0,
    top_p: 0.5,
    max_completion_tokens: 512,
    frequency_penalty: -1,
    presence_penalty: 0,
    stream_options: { include_usage: true },
  });
  assert.deepEqual(
    requestParameters({ ...profile, ...parseOptions({ includeUsage: false }) }),
    {},
  );
  assert.throws(() => parseOptions({ temperature: "3" }), /Temperature/);
  assert.throws(() => parseOptions({ maxTokens: "1.5" }), /whole number/);
  assert.throws(
    () => parseOptions({ maxTokens: "10", maxCompletionTokens: "10" }),
    /not both/,
  );
  assert.throws(
    () => requestParameters({ ...profile, parameters: { topP: -1 } }),
    /Top P/,
  );
  assert.throws(() => parseOptions({ inputPrice: "NaN" }), /Input Price/);
});

test("estimates configured costs with or without provider-reported cache hits", () => {
  const usage = { input: 1000, output: 500, total: 1500, cachedInput: 400 };
  assert.equal(
    estimateCost(usage, { inputPerMillion: 2, outputPerMillion: 4 }),
    0.004,
  );
  assert.equal(
    estimateCost(usage, {
      inputPerMillion: 2,
      cachedInputPerMillion: 0.5,
      outputPerMillion: 4,
    }),
    0.0034,
  );
  assert.equal(
    estimateCost(usage, { inputPerMillion: 0, outputPerMillion: 0 }),
    0,
  );
  assert.equal(estimateCost(usage, { inputPerMillion: 2 }), undefined);
  assert.equal(
    estimateCost(undefined, { inputPerMillion: 2, outputPerMillion: 4 }),
    undefined,
  );
});

test("never carries credentials to an edited endpoint without explicit input", () => {
  assert.equal(
    editedApiKey(
      profile,
      "http://localhost:11434/v1/chat/completions/",
      "",
      false,
    ),
    profile.apiKey,
  );
  assert.equal(
    editedApiKey(profile, "https://another.example/v1", "", false),
    undefined,
  );
  assert.equal(
    editedApiKey(profile, "https://another.example/v1", " new-key ", false),
    "new-key",
  );
  assert.equal(
    editedApiKey(profile, profile.endpoint, "new-key", true),
    undefined,
  );
});

test("native preference endpoint changes require confirmation for an unchanged key", () => {
  const old = credentialBinding(profile);
  assert.ok(old);
  assert.ok(!JSON.stringify(old).includes(profile.apiKey!));
  assert.equal(credentialBindingAction(undefined, old), "save");
  assert.equal(credentialBindingAction(undefined, undefined), "keep");
  assert.equal(
    credentialBindingAction(
      old,
      credentialBinding({
        ...profile,
        endpoint: "http://localhost:11434/v1/chat/completions",
      }),
    ),
    "keep",
  );
  assert.equal(
    credentialBindingAction(
      old,
      credentialBinding({
        ...profile,
        endpoint: "https://different.example/v1",
      }),
    ),
    "confirm",
  );
  assert.equal(
    credentialBindingAction(
      old,
      credentialBinding({
        ...profile,
        endpoint: "https://different.example/v1",
        apiKey: "different-key",
      }),
    ),
    "save",
  );
  assert.equal(
    credentialBindingAction(old, credentialBinding({ ...profile, apiKey: "" })),
    "keep",
  );
});

test("versioned settings preserve template overrides and reject invalid relationships", () => {
  const override = {
    id: "translate",
    name: "My translation",
    prompt: "Translate to {{language}}.",
    profileId: profile.id,
  };
  const custom = { id: "custom", name: "Explain", prompt: "Explain this." };
  const state: Settings = {
    version: 1,
    profiles: [profile],
    templates: [override, custom],
  };
  assert.deepEqual(decodeSettings(JSON.stringify(state)), state);
  const templates = resolveTemplates(state);
  assert.equal(templates.length, 5);
  assert.equal(
    templates.find((template) => template.id === "translate")?.name,
    override.name,
  );
  assert.equal(
    templateInstructions(override, " $& 中文 "),
    "Translate to $& 中文.",
  );
  assert.equal(resolveTemplates(EMPTY_SETTINGS).length, 4);
  assert.throws(
    () => removeProfile(state, profile.id),
    /associated prompt templates/,
  );
  assert.deepEqual(
    removeProfile({ ...state, templates: [custom] }, profile.id).profiles,
    [],
  );
  assert.throws(
    () => decodeSettings(JSON.stringify({ ...state, profiles: [] })),
    /missing profile/,
  );
  assert.throws(
    () =>
      decodeSettings(
        JSON.stringify({ ...state, profiles: [profile, profile] }),
      ),
    /duplicate ID/,
  );
  assert.throws(
    () =>
      decodeSettings(
        JSON.stringify({
          ...state,
          profiles: [{ ...profile, parameters: { temperature: -2 } }],
        }),
      ),
    /Temperature/,
  );
  assert.throws(() => decodeSettings("not json"), /not valid JSON/);
  assert.deepEqual(upsert([custom], { ...custom, name: "Updated" }), [
    { ...custom, name: "Updated" },
  ]);
});
