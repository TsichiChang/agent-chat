import { Alert, confirmAlert, showToast, Toast } from "@raycast/api";
import { useCallback, useEffect, useRef, useState } from "react";
import { useChat } from "./use-chat";
import { type Profile, completionURL, DEFAULT_PROFILE_ID } from "../lib/model";
import { raycastSelection } from "../lib/raycast-selection";
import { askWithContext, type ChatStart } from "../lib/workflow";

export function useWorkflowSession(profiles: Profile[], start: ChatStart) {
  const chat = useChat();
  const [profileId, setProfileId] = useState(
    start.profileId ?? DEFAULT_PROFILE_ID,
  );
  const profile = profiles.find((item) => item.id === profileId) ?? profiles[0];
  const [draft, setDraft] = useState(start.initialDraft ?? "");
  const [context, setContext] = useState(start.context);
  const [selectedId, setSelectedId] = useState("welcome");
  const [replacing, setReplacing] = useState(Boolean(start.replaceTarget));
  const started = useRef(false);
  const alive = useRef(true);
  const cancelReplacement = useRef(false);
  const latestId = chat.turns.at(-1)?.id;
  const locked = chat.running || replacing;

  useEffect(() => {
    setSelectedId(latestId ?? "welcome");
  }, [latestId]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const { session } = chat;
  const sendQuestion = useCallback(
    (text: string, selectedText?: string) => {
      setDraft("");
      setContext(undefined);
      return session.send(askWithContext(text, selectedText), {
        profile,
        instructions: session.hasCompletedTurn ? undefined : start.instructions,
      });
    },
    [session, profile, start.instructions],
  );

  function sendText(text: string) {
    if (!text.trim() || locked || session.getSnapshot().running) return;
    return sendQuestion(text, context);
  }

  // Only a launch query or explicitly invoked quick action starts a request automatically.
  useEffect(() => {
    const initialQuestion = start.question;
    if (!initialQuestion?.trim() || started.current) return;
    const timeout = setTimeout(async () => {
      if (started.current || !alive.current) return;
      started.current = true;
      if (start.replaceTarget) setReplacing(true);
      try {
        const turn = await sendQuestion(initialQuestion, start.context);
        if (
          start.replaceTarget &&
          turn?.status === "complete" &&
          alive.current
        ) {
          try {
            await raycastSelection.replace(
              start.replaceTarget,
              turn.answer,
              () => alive.current && !cancelReplacement.current,
            );
            if (alive.current)
              await showToast(Toast.Style.Success, "Selected text replaced");
          } catch (e) {
            if (alive.current)
              await showToast(
                Toast.Style.Failure,
                "Could not replace selected text",
                e instanceof Error ? e.message : String(e),
              );
          }
        }
      } catch (e) {
        if (alive.current)
          await showToast(
            Toast.Style.Failure,
            "Could not start request",
            e instanceof Error ? e.message : String(e),
          );
      } finally {
        if (alive.current) setReplacing(false);
      }
    }, 0);
    return () => clearTimeout(timeout);
  }, [sendQuestion, start.question, start.context, start.replaceTarget]);

  async function selectProfile(next: Profile) {
    if (locked || session.getSnapshot().running) return false;
    if (
      session.hasCompletedTurn &&
      completionURL(next.endpoint) !== completionURL(profile.endpoint)
    ) {
      const confirmed = await confirmAlert({
        title: "Switch API Endpoint?",
        message: `The next request will send this conversation's previous messages to ${new URL(next.endpoint).host}.`,
        primaryAction: {
          title: "Switch Endpoint",
          style: Alert.ActionStyle.Default,
        },
      });
      if (!confirmed) return false;
    }
    setProfileId(next.id);
    return true;
  }

  function newChat() {
    if (locked || !session.reset()) return;
    setDraft("");
    setContext(undefined);
    setSelectedId("welcome");
  }

  return {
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
    cancelAutomaticReplacement: () => {
      cancelReplacement.current = true;
    },
  };
}
