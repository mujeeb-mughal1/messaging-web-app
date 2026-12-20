import { pool } from "../db/pool.js";

function parsePositiveInt(value) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function notifyConversationCreated(req, conversation, participantIds) {
  const io = req.app.get("io");
  if (!io) return;

  const roomName = `conversation:${conversation.id}`;

  for (const memberId of participantIds) {
    io.in(`user:${memberId}`).socketsJoin(roomName);
    io.to(`user:${memberId}`).emit("conversation:created", {
      conversation,
    });
  }
}

export async function createOrGetDirectConversation(req, res) {
  const currentUserId = parsePositiveInt(req.user?.id);
  const recipientId = parsePositiveInt(req.body?.recipientId);

  if (!currentUserId) {
    return res.status(401).json({ error: "Authorization required." });
  }

  if (!recipientId) {
    return res.status(400).json({ error: "Valid recipientId is required." });
  }

  if (currentUserId === recipientId) {
    return res.status(400).json({
      error: "Cannot start a direct conversation with yourself.",
    });
  }

  const client = await pool.connect();

  try {
    const recipientCheck = await client.query(
      `SELECT id FROM users WHERE id = $1`,
      [recipientId]
    );

    if (!recipientCheck.rows[0]) {
      return res.status(404).json({ error: "Recipient user not found." });
    }

    await client.query("BEGIN");

    const existingQuery = await client.query(
      `
      SELECT c.id, c.is_group, c.name, c.created_at
      FROM conversations c
      JOIN conversation_participants cp ON cp.conversation_id = c.id
      WHERE c.is_group = FALSE
        AND cp.user_id IN ($1, $2)
      GROUP BY c.id
      HAVING COUNT(DISTINCT cp.user_id) = 2
         AND COUNT(*) = 2
      LIMIT 1
      `,
      [currentUserId, recipientId]
    );

    if (existingQuery.rows[0]) {
      await client.query("COMMIT");
      return res.status(200).json({
        conversation: existingQuery.rows[0],
        created: false,
      });
    }

    const convResult = await client.query(
      `
      INSERT INTO conversations (is_group, name)
      VALUES (FALSE, NULL)
      RETURNING id, is_group, name, created_at
      `
    );

    const conversation = convResult.rows[0];
    const participantIds = [currentUserId, recipientId];

    await client.query(
      `
      INSERT INTO conversation_participants (conversation_id, user_id)
      VALUES ($1, $2), ($1, $3)
      `,
      [conversation.id, currentUserId, recipientId]
    );

    await client.query("COMMIT");

    notifyConversationCreated(req, conversation, participantIds);

    return res.status(201).json({
      conversation,
      created: true,
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("CreateOrGetDirectConversation error:", error);
    return res.status(500).json({ error: "Internal server error." });
  } finally {
    client.release();
  }
}

export async function createGroupConversation(req, res) {
  const currentUserId = parsePositiveInt(req.user?.id);
  const rawName = req.body?.name;
  const rawParticipantIds = req.body?.participantIds;

  if (!currentUserId) {
    return res.status(401).json({ error: "Authorization required." });
  }

  if (typeof rawName !== "string" || !rawName.trim()) {
    return res.status(400).json({ error: "Group name is required." });
  }

  if (!Array.isArray(rawParticipantIds)) {
    return res
      .status(400)
      .json({ error: "participantIds must be an array." });
  }

  const parsedIds = rawParticipantIds
    .map(parsePositiveInt)
    .filter((id) => id !== null);

  if (parsedIds.length !== rawParticipantIds.length) {
    return res
      .status(400)
      .json({ error: "All participantIds must be positive integers." });
  }

  const memberIds = Array.from(new Set([currentUserId, ...parsedIds]));

  if (memberIds.length < 2) {
    return res.status(400).json({
      error: "A group conversation requires at least one other participant.",
    });
  }

  const client = await pool.connect();

  try {
    const usersCheck = await client.query(
      `SELECT id FROM users WHERE id = ANY($1::int[])`,
      [memberIds]
    );

    if (usersCheck.rows.length !== memberIds.length) {
      return res
        .status(400)
        .json({ error: "One or more participant users do not exist." });
    }

    await client.query("BEGIN");

    const convResult = await client.query(
      `
      INSERT INTO conversations (is_group, name)
      VALUES (TRUE, $1)
      RETURNING id, is_group, name, created_at
      `,
      [rawName.trim()]
    );

    const conversation = convResult.rows[0];

    await client.query(
      `
      INSERT INTO conversation_participants (conversation_id, user_id)
      SELECT $1, unnest($2::int[])
      `,
      [conversation.id, memberIds]
    );

    await client.query("COMMIT");

    notifyConversationCreated(req, conversation, memberIds);

    return res.status(201).json({ conversation });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("CreateGroupConversation error:", error);
    return res.status(500).json({ error: "Internal server error." });
  } finally {
    client.release();
  }
}

export async function getMyConversations(req, res) {
  const currentUserId = parsePositiveInt(req.user?.id);

  if (!currentUserId) {
    return res.status(401).json({ error: "Authorization required." });
  }

  try {
    const sql = `
      SELECT
        c.id,
        c.is_group,
        c.name,
        c.created_at,
        last_msg.content AS last_message_content,
        last_msg.image_url AS last_message_image_url,
        last_msg.sender_id AS last_message_sender_id,
        last_msg.created_at AS last_message_at,
        COALESCE(
          json_agg(
            DISTINCT jsonb_build_object(
              'id', u.id,
              'username', u.username,
              'display_name', u.display_name,
              'avatar_url', u.avatar_url,
              'last_seen_at', u.last_seen_at
            )
          ) FILTER (WHERE u.id IS NOT NULL),
          '[]'::json
        ) AS participants
      FROM conversations c
      JOIN conversation_participants my_cp
        ON my_cp.conversation_id = c.id
       AND my_cp.user_id = $1
      JOIN conversation_participants all_cp
        ON all_cp.conversation_id = c.id
      JOIN users u
        ON u.id = all_cp.user_id
      LEFT JOIN LATERAL (
        SELECT
          m.content,
          m.image_url,
          m.sender_id,
          m.created_at
        FROM messages m
        WHERE m.conversation_id = c.id
        ORDER BY m.created_at DESC, m.id DESC
        LIMIT 1
      ) last_msg ON TRUE
      GROUP BY
        c.id,
        c.is_group,
        c.name,
        c.created_at,
        last_msg.content,
        last_msg.image_url,
        last_msg.sender_id,
        last_msg.created_at
      ORDER BY COALESCE(last_msg.created_at, c.created_at) DESC, c.id DESC
    `;

    const result = await pool.query(sql, [currentUserId]);
    return res.status(200).json({ conversations: result.rows });
  } catch (error) {
    console.error("GetMyConversations error:", error);
    return res.status(500).json({ error: "Internal server error." });
  }
}