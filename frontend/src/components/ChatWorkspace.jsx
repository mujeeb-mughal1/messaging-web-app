import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import { useChatSync } from "../hooks/useChatSync.js";
import { ConversationSidebar } from "./ConversationSidebar.jsx";
import { MessageThread } from "./MessageThread.jsx";
import { NewChatModal } from "./NewChatModal.jsx";

export function ChatWorkspace() {
  const { user, logout } = useAuth();
  const [modalOpenSignal, setModalOpenSignal] = useState(null);

  const {
    conversations,
    activeId,
    activeConversation,
    messages,
    loadingConvos,
    loadingMessages,
    sending,
    error,
    loadConversations,
    selectConversation,
    sendMessage,
    setError,
    clearError,
  } = useChatSync({ enabled: Boolean(user) });

  useEffect(() => {
    if (!user) {
      setModalOpenSignal(null);
    }
  }, [user]);

  const handleOpenNewChat = useCallback((isGroup = false) => {
    setModalOpenSignal({ isGroup, seq: Date.now() });
  }, []);

  const handleConversationCreated = useCallback(
    async (newConversationId) => {
      await loadConversations({ silent: true });
      selectConversation(newConversationId);
    },
    [loadConversations, selectConversation]
  );

  return (
    <div className="chat-layout">
      <ConversationSidebar
        user={user}
        conversations={conversations}
        activeId={activeId}
        loading={loadingConvos}
        onSelectConversation={selectConversation}
        onOpenNewChat={handleOpenNewChat}
        onLogout={logout}
      />

      <section className="chat-main">
        {error && (
          <div className="chat-banner-error" role="alert">
            <span>{error}</span>
            <button type="button" onClick={clearError}>
              Dismiss
            </button>
          </div>
        )}

        <MessageThread
          user={user}
          conversation={activeConversation}
          messages={messages}
          loading={loadingMessages}
          sending={sending}
          onSendMessage={sendMessage}
        />
      </section>

      <NewChatModal
        openSignal={modalOpenSignal}
        onCreated={handleConversationCreated}
        onError={setError}
        onClearError={clearError}
      />
    </div>
  );
}