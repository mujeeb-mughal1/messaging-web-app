import { useEffect, useRef, useState } from "react";
import {
  formatTime,
  getConversationSubtitle,
  getConversationTitle,
} from "../utils/chatFormatters.js";

export function MessageThread({
  user,
  conversation,
  messages,
  loading,
  sending,
  onSendMessage,
}) {
  const [draft, setDraft] = useState("");
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, conversation?.id]);

  async function handleSubmit(event) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || sending) return;

    const ok = await onSendMessage(content);
    if (ok) {
      setDraft((prev) => (prev.trim() === content ? "" : prev));
    }
  }

  if (!conversation) {
    return (
      <div className="chat-placeholder">
        <p>Select a conversation or start a new chat to begin messaging.</p>
      </div>
    );
  }

  return (
    <>
      <header className="thread-header">
        <div>
          <h3>{getConversationTitle(conversation, user.id)}</h3>
          <span>{getConversationSubtitle(conversation, user.id)}</span>
        </div>
      </header>

      <div className="message-list">
        {loading ? (
          <p className="thread-empty">Loading messages...</p>
        ) : messages.length === 0 ? (
          <p className="thread-empty">No messages yet. Say hello!</p>
        ) : (
          messages.map((msg) => {
            const isMine = Number(msg.sender_id) === Number(user.id);
            return (
              <div
                key={msg.id}
                className={`message-row ${isMine ? "mine" : "theirs"}`}
              >
                <div className="message-bubble">
                  {!isMine && conversation.is_group && (
                    <span className="message-sender">
                      {msg.sender_display_name || msg.sender_username}
                    </span>
                  )}
                  <p>{msg.content}</p>
                  <time className="message-time">
                    {formatTime(msg.created_at)}
                  </time>
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={handleSubmit} className="composer-form">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Write a message..."
          disabled={sending}
        />
        <button type="submit" disabled={sending || !draft.trim()}>
          {sending ? "Sending..." : "Send"}
        </button>
      </form>
    </>
  );
}