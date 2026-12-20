import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import { apiRequest } from "../api/client.js";
import { connectSocket } from "../api/socket.js";

const initialState = {
  conversations: [],
  activeId: null,
  messages: [],
  loadingConvos: true,
  loadingMessages: false,
  sending: false,
  error: "",
};

function chatReducer(state, action) {
  switch (action.type) {
    case "SET_ERROR":
      return { ...state, error: action.error };
    case "CLEAR_ERROR":
      return { ...state, error: "" };
    case "CONVOS_LOADING":
      return { ...state, loadingConvos: true };
    case "CONVOS_LOADED": {
      const nextActiveId =
        state.activeId !== null && state.activeId !== undefined
          ? state.activeId
          : action.conversations[0]?.id ?? null;
      return {
        ...state,
        conversations: action.conversations,
        activeId: nextActiveId,
        loadingConvos: false,
      };
    }
    case "CONVOS_ERROR":
      return { ...state, error: action.error, loadingConvos: false };
    case "SELECT_CONVERSATION":
      return {
        ...state,
        activeId: action.conversationId,
        loadingMessages: Boolean(action.conversationId),
        messages: [],
      };
    case "MESSAGES_LOADING":
      return { ...state, loadingMessages: true };
    case "MESSAGES_LOADED":
      return {
        ...state,
        messages: action.messages,
        loadingMessages: false,
      };
    case "MESSAGES_ERROR":
      return { ...state, error: action.error, loadingMessages: false };
    case "SEND_START":
      return { ...state, sending: true, error: "" };
    case "SEND_SUCCESS": {
      const { conversationId, message, isActive } = action;
      const alreadyExists = state.messages.some(
        (m) => Number(m.id) === Number(message.id)
      );
      return {
        ...state,
        sending: false,
        conversations: state.conversations.map((c) =>
          Number(c.id) === Number(conversationId)
            ? {
                ...c,
                last_message_content: message.content,
                last_message_sender_id: message.sender_id,
                last_message_at: message.created_at,
              }
            : c
        ),
        messages:
          isActive && !alreadyExists
            ? [...state.messages, message]
            : state.messages,
      };
    }
    case "MESSAGE_RECEIVED": {
      const { conversationId, message, isActive } = action;
      const alreadyExists = state.messages.some(
        (m) => Number(m.id) === Number(message.id)
      );
      return {
        ...state,
        conversations: state.conversations.map((c) =>
          Number(c.id) === Number(conversationId)
            ? {
                ...c,
                last_message_content: message.content,
                last_message_sender_id: message.sender_id,
                last_message_at: message.created_at,
              }
            : c
        ),
        messages:
          isActive && !alreadyExists
            ? [...state.messages, message]
            : state.messages,
      };
    }
    case "SEND_ERROR":
      return { ...state, sending: false, error: action.error };
    default:
      return state;
  }
}

export function useChatSync({ enabled = true } = {}) {
  const [state, dispatch] = useReducer(chatReducer, initialState);
  const activeIdRef = useRef(state.activeId);
  const messageRequestSeqRef = useRef(0);

  useEffect(() => {
    activeIdRef.current = state.activeId;
  }, [state.activeId]);

  const activeConversation = useMemo(
    () =>
      state.conversations.find(
        (c) => Number(c.id) === Number(state.activeId)
      ) || null,
    [state.conversations, state.activeId]
  );

  const loadConversations = useCallback(async ({ silent = false } = {}) => {
    if (!silent) dispatch({ type: "CONVOS_LOADING" });
    try {
      const data = await apiRequest("/conversations");
      dispatch({
        type: "CONVOS_LOADED",
        conversations: data.conversations || [],
      });
    } catch (err) {
      if (!silent) {
        dispatch({
          type: "CONVOS_ERROR",
          error: err?.message || "Failed to load conversations.",
        });
      }
    }
  }, []);

  const loadMessages = useCallback(
    async (conversationId, { silent = false, signal } = {}) => {
      const requestSeq = ++messageRequestSeqRef.current;

      if (!conversationId) {
        if (requestSeq === messageRequestSeqRef.current) {
          dispatch({ type: "MESSAGES_LOADED", messages: [] });
        }
        return;
      }

      if (!silent) dispatch({ type: "MESSAGES_LOADING" });

      try {
        const data = await apiRequest(
          `/conversations/${conversationId}/messages`,
          { signal }
        );
        const isCurrent =
          requestSeq === messageRequestSeqRef.current &&
          Number(activeIdRef.current) === Number(conversationId);

        if (!isCurrent) return;
        dispatch({ type: "MESSAGES_LOADED", messages: data.messages || [] });
      } catch (err) {
        if (err?.name === "AbortError" || signal?.aborted) return;
        const isCurrent =
          requestSeq === messageRequestSeqRef.current &&
          Number(activeIdRef.current) === Number(conversationId);

        if (!silent && isCurrent) {
          dispatch({
            type: "MESSAGES_ERROR",
            error: err?.message || "Failed to load messages.",
          });
        }
      }
    },
    []
  );

  const selectConversation = useCallback((conversationId) => {
    messageRequestSeqRef.current += 1;
    dispatch({ type: "SELECT_CONVERSATION", conversationId });
  }, []);

  const sendMessage = useCallback(async (rawContent) => {
    const content = rawContent.trim();
    const targetId = activeIdRef.current;
    if (!content || !targetId) return false;

    dispatch({ type: "SEND_START" });
    try {
      const data = await apiRequest(`/conversations/${targetId}/messages`, {
        method: "POST",
        body: { content },
      });

      if (data.message) {
        dispatch({
          type: "SEND_SUCCESS",
          conversationId: targetId,
          message: data.message,
          isActive: Number(activeIdRef.current) === Number(targetId),
        });
      }
      return true;
    } catch (err) {
      const msg = err?.message || "Failed to send message.";
      if (Number(activeIdRef.current) === Number(targetId)) {
        dispatch({ type: "SEND_ERROR", error: msg });
      } else {
        dispatch({ type: "SEND_ERROR", error: "" });
      }
      return false;
    }
  }, []);

  const setError = useCallback((error) => {
    dispatch({ type: "SET_ERROR", error });
  }, []);

  const clearError = useCallback(() => {
    dispatch({ type: "CLEAR_ERROR" });
  }, []);

  useEffect(() => {
    if (!enabled) return;
    loadConversations();
  }, [enabled, loadConversations]);

  useEffect(() => {
    if (!enabled || !state.activeId) {
      messageRequestSeqRef.current += 1;
      dispatch({ type: "MESSAGES_LOADED", messages: [] });
      return;
    }

    const controller = new AbortController();
    loadMessages(state.activeId, { signal: controller.signal });

    return () => controller.abort();
  }, [enabled, state.activeId, loadMessages]);

  useEffect(() => {
    if (!enabled) return;

    const socket = connectSocket();

    const handleMessageCreated = ({ conversationId, message }) => {
      if (!message) return;
      const convId = Number(conversationId ?? message.conversation_id);
      dispatch({
        type: "MESSAGE_RECEIVED",
        conversationId: convId,
        message,
        isActive: Number(activeIdRef.current) === convId,
      });
    };

    const handleConversationCreated = () => {
      loadConversations({ silent: true });
    };

    socket.on("message:created", handleMessageCreated);
    socket.on("conversation:created", handleConversationCreated);

    const interval = setInterval(() => {
      if (socket.connected) return;
      loadConversations({ silent: true });
      if (activeIdRef.current) {
        loadMessages(activeIdRef.current, { silent: true });
      }
    }, 5000);

    return () => {
      socket.off("message:created", handleMessageCreated);
      socket.off("conversation:created", handleConversationCreated);
      clearInterval(interval);
    };
  }, [enabled, loadConversations, loadMessages]);

  useEffect(() => {
    if (!enabled || !state.activeId) return;
    const socket = connectSocket();
    socket.emit("conversation:join", state.activeId);
  }, [enabled, state.activeId]);

  return {
    ...state,
    activeConversation,
    loadConversations,
    selectConversation,
    sendMessage,
    setError,
    clearError,
  };
}