export function getConversationTitle(conversation, currentUserId) {
  if (!conversation) return "";
  if (conversation.is_group) {
    return conversation.name || "Untitled Group";
  }
  const other = (conversation.participants || []).find(
    (p) => Number(p.id) !== Number(currentUserId)
  );
  return other ? other.display_name || other.username : "Direct Message";
}

export function getConversationSubtitle(conversation, currentUserId) {
  if (!conversation) return "";
  if (conversation.is_group) {
    const count = conversation.participants?.length || 0;
    return `${count} members`;
  }
  const other = (conversation.participants || []).find(
    (p) => Number(p.id) !== Number(currentUserId)
  );
  return other ? `@${other.username}` : "";
}

export function formatTime(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}