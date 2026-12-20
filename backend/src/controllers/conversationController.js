import { pool } from "../db/pool.js";

const MAX_MESSAGE_LENGTH = 4000;
const MAX_URL_LENGTH = 2048;

function parsePositiveInt(value) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function isSafeImageUrl(value) {
  if (value.length > MAX_URL_LENGTH) return false;
  if (value.startsWith("/uploads/")) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

async function checkConversationAccess(conversationId, userId) {
  const result = await pool.query(
    `
    SELECT
      c.id,
      EXISTS (
        SELECT 1
        FROM conversation_participants cp
        WHERE cp.conversation_id = c.id AND cp.user_id = $2
      ) AS is_member
    FROM conversations c
    WHERE c.id = $1
    `,
    [conversationId, userId]
  );

  const row = result.rows[0];
  if (!row) {
    return { status: 404, error: "Conversation not found." };
  }

  if (!row.is_member) {
    return {
      status: 403,
      error: "You are not a participant in this conversation.",
    };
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

  const content = rawContent.trim();
  if (content.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({
      error: `Message content cannot exceed ${MAX_MESSAGE_LENGTH} characters.`,
    });
  }

  if (
    rawImageUrl !== undefined &&
    rawImageUrl !== null &&
    typeof rawImageUrl !== "string"
  ) {
    return res.status(400).json({ error: "image_url must be a string." });
  }

  let imageUrl = null;
  if (typeof rawImageUrl === "string") {
    const trimmedUrl = rawImageUrl.trim();
    if (trimmedUrl) {
      if (!isSafeImageUrl(trimmedUrl)) {
        return res
          .status(400)
          .json({ error: "image_url must be a valid http(s) or /uploads URL." });
      }
      imageUrl = trimmedUrl;
    }
  }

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
      SELECT
        username AS sender_username,
        display_name AS sender_display_name,
        avatar_url AS sender_avatar_url
      FROM users
      WHERE id = $1
      `,
      [currentUserId]
    );

    const message = {
      ...insertResult.rows[0],
      ...senderResult.rows[0],
    };

    const io = req.app.get("io");
    if (io) {
      io.to(`conversation:${conversationId}`).emit("message:created", {
        conversationId,
        message,
      });
    }

    return res.status(201).json({ message });
  } catch (error) {
    console.error("SendMessage error:", error);
    return res.status(500).json({ error: "Internal server error." });
  }
} 