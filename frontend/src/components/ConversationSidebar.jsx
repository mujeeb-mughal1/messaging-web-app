import { formatTime, getConversationTitle } from "../utils/chatFormatters.js";

export function ConversationSidebar({
  user,
  conversations,
  activeId,
  loading,
  onSelectConversation,
  onOpenNewChat,
  onLogout,
}) {
  return (
    <aside className="chat-sidebar">
      <div className="sidebar-header">
        <div>
          <h2>Chats</h2>
          <span className="current-user">@{user.username}</span>
        </div>
        <div className="sidebar-actions">
          <button type="button" onClick={() => onOpenNewChat(false)}>
            + Chat
          </button>
          <button type="button" onClick={() => onOpenNewChat(true)}>
            + Group
          </button>
          <button type="button" onClick={onLogout} className="btn-secondary">
            Logout
          </button>
        </div>
      </div>

      {loading ? (
        <p className="sidebar-empty">Loading conversations...</p>
      ) : conversations.length === 0 ? (
        <p className="sidebar-empty">
          No conversations yet. Start a direct chat or group above.
        </p>
      ) : (
        <ul className="conversation-list">
          {conversations.map((conv) => {
            const isSelected = Number(conv.id) === Number(activeId);
            const title = getConversationTitle(conv, user.id);
            const preview =
              conv.last_message_content ||
              (conv.last_message_image_url ? "Sent an image" : "No messages yet");

            return (
              <li key={conv.id}>
                <button
                  type="button"
                  className={`conversation-item ${isSelected ? "active" : ""}`}
                  onClick={() => onSelectConversation(conv.id)}
                >
                  <div className="conversation-top">
                    <strong>{title}</strong>
                    <span>{formatTime(conv.last_message_at)}</span>
                  </div>
                  <p className="conversation-preview">{preview}</p>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}