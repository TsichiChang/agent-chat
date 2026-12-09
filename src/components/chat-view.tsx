import {
  Action,
  ActionPanel,
  Color,
  Detail,
  Form,
  Icon,
  Keyboard,
  List,
  openExtensionPreferences,
  useNavigation,
} from "@raycast/api";
import { useWorkflowSession } from "../hooks/use-workflow-session";
import {
  type Turn,
  sessionMetrics,
  transcript,
  turnMarkdown,
} from "../lib/conversation";
import { type Profile, modelId, DEFAULT_PROFILE_ID } from "../lib/model";
import type { ChatStart } from "../lib/workflow";
import { ModelPicker } from "./model-picker";

const statusLabel = {
  streaming: "Generating…",
  complete: "Answered",
  stopped: "Stopped",
  error: "Failed",
};
const statusIcon = {
  streaming: { source: Icon.SpeechBubbleActive, tintColor: Color.Blue },
  complete: Icon.SpeechBubble,
  stopped: { source: Icon.Stop, tintColor: Color.SecondaryText },
  error: { source: Icon.ExclamationMark, tintColor: Color.Red },
};

function ComposeMessage({
  initialText,
  onSend,
}: {
  initialText: string;
  onSend: (text: string) => void;
}) {
  const { pop } = useNavigation();
  return (
    <Form
      navigationTitle="Write Message"
      actions={
        <ActionPanel>
          <Action.SubmitForm
            title="Send Message"
            icon={Icon.ArrowRight}
            onSubmit={(values: { message: string }) => {
              if (!values.message.trim()) return false;
              onSend(values.message);
              pop();
            }}
          />
        </ActionPanel>
      }
    >
      <Form.TextArea
        id="message"
        title="Message"
        defaultValue={initialText}
        placeholder="Ask a question or paste text…"
        autoFocus
      />
    </Form>
  );
}

function ResponseActions({ turn }: { turn: Turn }) {
  if (!turn.answer) return null;
  const label = turn.status === "complete" ? "Response" : "Partial Response";
  return (
    <>
      <Action.CopyToClipboard title={`Copy ${label}`} content={turn.answer} />
      {turn.status !== "streaming" && (
        <Action.Paste title={`Paste ${label}`} content={turn.answer} />
      )}
    </>
  );
}

function ResponseDetail({ turn }: { turn: Turn }) {
  return (
    <Detail
      markdown={turnMarkdown(turn)}
      actions={
        turn.answer ? (
          <ActionPanel>
            <ResponseActions turn={turn} />
          </ActionPanel>
        ) : undefined
      }
    />
  );
}

export function ChatView({
  profiles,
  start = {},
}: {
  profiles: Profile[];
  start?: ChatStart;
}) {
  const {
    chat,
    profile,
    draft,
    setDraft,
    context,
    selectedId,
    setSelectedId,
    replacing,
    locked,
    latestId,
    sendText,
    selectProfile,
    newChat,
    cancelAutomaticReplacement,
  } = useWorkflowSession(profiles, start);

  function primaryActions(turn?: Turn) {
    if (chat.running)
      return (
        <Action
          title="Stop Response"
          icon={Icon.Stop}
          onAction={chat.session.stop}
        />
      );
    if (replacing)
      return (
        <Action
          title="Cancel Replacement"
          icon={Icon.Stop}
          onAction={cancelAutomaticReplacement}
        />
      );

    const hasDraft = Boolean(draft.trim());
    return (
      <>
        {hasDraft && (
          <Action
            title="Send Message"
            icon={Icon.ArrowRight}
            onAction={() => void sendText(draft)}
          />
        )}
        <Action.Push
          title={hasDraft ? "Edit Multiline Message" : "Write Message"}
          icon={Icon.Pencil}
          target={
            <ComposeMessage
              initialText={hasDraft ? draft : ""}
              onSend={sendText}
            />
          }
        />
        {turn && turn.id === latestId && (
          <Action
            title={
              turn.status === "complete"
                ? "Regenerate Response"
                : "Retry Last Message"
            }
            icon={Icon.ArrowClockwise}
            shortcut={Keyboard.Shortcut.Common.Refresh}
            onAction={() => void chat.session.regenerateLast(turn.id, profile)}
          />
        )}
        <Action.Push
          title="Switch Model"
          icon={Icon.Gear}
          shortcut={{ modifiers: ["cmd", "shift"], key: "m" }}
          target={
            <ModelPicker
              profiles={profiles}
              selected={profile.id}
              onSelect={selectProfile}
            />
          }
        />
        {(chat.turns.length > 0 || context) && (
          <Action
            title="New Chat"
            icon={Icon.Plus}
            shortcut={Keyboard.Shortcut.Common.New}
            onAction={newChat}
          />
        )}
      </>
    );
  }

  // Every row exposes the same session actions, including the full transcript.
  const sessionActions = !replacing && (
    <>
      {chat.turns.length > 0 && (
        <Action.CopyToClipboard
          title="Copy Conversation"
          content={transcript(chat.turns)}
        />
      )}
      {chat.stats.requests > 0 && (
        <Action.Push
          title="View Session Usage"
          icon={Icon.BarChart}
          target={<Detail markdown={sessionMetrics(chat.stats)} />}
        />
      )}
      <Action
        title="Open Extension Preferences"
        icon={Icon.Gear}
        onAction={openExtensionPreferences}
      />
    </>
  );

  function actions(turn?: Turn) {
    return (
      <ActionPanel>
        <ActionPanel.Section>{primaryActions(turn)}</ActionPanel.Section>
        {!replacing && (
          <ActionPanel.Section>
            {turn && <ResponseActions turn={turn} />}
            {turn && turn.status !== "streaming" && (
              <Action.Push
                title="View Full Response"
                icon={Icon.Maximize}
                target={<ResponseDetail turn={turn} />}
              />
            )}
            {sessionActions}
          </ActionPanel.Section>
        )}
      </ActionPanel>
    );
  }

  const welcome = [
    `# ${start.title ?? "Chat with AI"}`,
    `**Model:** ${modelId(profile)} · ${profile.name}`,
    start.notice ? `_${start.notice}_` : "",
    context
      ? `Selected text will be included in your first message:\n\n${context}`
      : "Type a message above and press **Enter**. The reply will stream here. Send another message to continue the conversation.",
    "Use **Write Message** for multiline input or **Switch Model** to select another saved profile. Add models and templates with **Manage AI Settings**.",
  ]
    .filter(Boolean)
    .join("\n\n");
  return (
    <List
      navigationTitle={`${start.title ?? "Chat"} · ${profile.id === DEFAULT_PROFILE_ID ? modelId(profile) : `${profile.name} · ${modelId(profile)}`}`}
      searchBarPlaceholder={
        chat.running
          ? "Generating… (Enter to stop)"
          : replacing
            ? "Verifying selection…"
            : context
              ? "Ask about the selected text…"
              : "Type a message and press Enter…"
      }
      searchText={draft}
      onSearchTextChange={setDraft}
      filtering={false}
      isLoading={locked}
      isShowingDetail
      selectedItemId={selectedId}
      onSelectionChange={(id) => {
        if (id) setSelectedId(id);
      }}
    >
      {chat.turns.length === 0 ? (
        <List.Item
          id="welcome"
          title={context ? "Selected Text" : "New Conversation"}
          icon={Icon.SpeechBubble}
          detail={<List.Item.Detail markdown={welcome} />}
          actions={actions()}
        />
      ) : (
        <List.Section title="Conversation">
          {chat.turns.map((turn) => (
            <List.Item
              key={turn.id}
              id={turn.id}
              title={(
                turn.question.split(/\r?\n/).find((line) => line.trim()) ??
                "Message"
              )
                .trim()
                .slice(0, 120)}
              icon={statusIcon[turn.status]}
              accessories={[{ text: statusLabel[turn.status] }]}
              detail={<List.Item.Detail markdown={turnMarkdown(turn)} />}
              actions={actions(turn)}
            />
          ))}
        </List.Section>
      )}
    </List>
  );
}
