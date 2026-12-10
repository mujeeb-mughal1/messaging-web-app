import { pool } from "../db/pool.js";

function parsePositiveInt(value) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

async function checkConversationAccess(conversationId, userId) {
  const convResult = await pool.query(
    `SELECT id FROM conversations WHERE id = $1`,
    [conversationId]
  );

  if (!convResult.rows[0]) {
    return { status: 404, error: "Conversation not found." };
  }

  const memberResult = await pool.query(
    `
    SELECT 1
    FROM conversation_participants
    WHERE conversation_id = $1 AND user_id = $2
    `,
    [conversationId, userId]
  );

  if (!memberResult.rows[0]) {
    return { status: 403, error: "You are not a participant in this conversation." };
  }

  return { status: 200 };
}

export async function getMessages(req, res) {
  const currentUserId = parsePositiveInt(req.user?.id);
  const conversationId = parsePositiveInt(req.params?.conversationId);

  if (!currentUserId) {
    return res.status(401).json({ error: "Authorization required." });
  }

  if (!conversationId) {
    return res.status(400).json({ error: "Valid conversationId is required." });
  }

  try {
    const access = await checkConversationAccess(conversationId, currentUserId);
    if (access.status !== 200) {
      return res.status(access.status).json({ error: access.error });
    }

    const sql = `
      SELECT
        m.id,
        m.conversation_id,
        m.sender_id,
        u.username AS sender_username,
        u.display_name AS sender_display_name,
        u.avatar_url AS sender_avatar_url,
        m.content,
        m.image_url,
        m.created_at
      FROM messages m
      JOIN users u ON u.id = m.sender_id
      WHERE m.conversation_id = $1
      ORDER BY m.created_at ASC, m.id ASC
    `;

    const result = await pool.query(sql, [conversationId]);
    return res.status(200).json({ messages: result.rows });
  } catch (error) {
    console.error("GetMessages error:", error);
    return res.status(500).json({ error: "Internal server error." });
  }
}

export async function sendMessage(req, res) {
  const currentUserId = parsePositiveInt(req.user?.id);
  const conversationId = parsePositiveInt(req.params?.conversationId);
  const rawContent = req.body?.content;
  const rawImageUrl = req.body?.image_url;

  if (!currentUserId) {
    return res.status(401).json({ error: "Authorization required." });
  }

  if (!conversationId) {
    return res.status(400).json({ error: "Valid conversationId is required." });
  }

  if (typeof rawContent !== "string" || !rawContent.trim()) {
    return res.status(400).json({ error: "Message content cannot be empty." });
  }

  if (rawImageUrl !== undefined && rawImageUrl !== null && typeof rawImageUrl !== "string") {
    return res.status(400).json({ error: "image_url must be a string." });
  }

  const content = rawContent.trim();
  const imageUrl = typeof rawImageUrl === "string" ? rawImageUrl.trim() || null : null;

  try {
    const access = await checkConversationAccess(conversationId, currentUserId);
    if (access.status !== 200) {
      return res.status(access.status).json({ error: access.error });
    }

    const insertResult = await pool.query(
      `
      INSERT INTO messages (conversation_id, sender_id, content, image_url)
      VALUES ($1, $2, $3, $4)
      RETURNING id, conversation_id, sender_id, content, image_url, created_at
      `,
      [conversationId, currentUserId, content, imageUrl]
    );

    const senderResult = await pool.query(
      `
      SELECT username AS sender_username, display_name AS sender_display_name, avatar_url AS sender_avatar_url
      FROM users
      WHERE id = $1
      `,
      [currentUserId]
    );

    const message = {
      ...insertResult.rows[0],
      ...senderResult.rows[0],
    };

    return res.status(201).json({ message });
  } catch (error) {
    console.error("SendMessage error:", error);
    return res.status(500).json({ error: "Internal server error." });
  }
}