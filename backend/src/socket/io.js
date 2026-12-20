import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import { pool } from "../db/pool.js";

function parsePositiveInt(value) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

async function isConversationMember(conversationId, userId) {
  const result = await pool.query(
    `
    SELECT 1
    FROM conversation_participants
    WHERE conversation_id = $1 AND user_id = $2
    `,
    [conversationId, userId]
  );
  return Boolean(result.rows[0]);
}

export function initSocketServer(httpServer, clientOrigin) {
  const io = new Server(httpServer, {
    cors: {
      origin: clientOrigin,
      credentials: true,
    },
  });

  io.use((socket, next) => {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      return next(new Error("Server authentication misconfigured."));
    }

    const token = socket.handshake.auth?.token;
    if (!token || typeof token !== "string") {
      return next(new Error("Authentication required."));
    }

    try {
      const payload = jwt.verify(token, secret);
      const userId = parsePositiveInt(payload.userId);
      if (!userId) {
        return next(new Error("Invalid token payload."));
      }
      socket.data.user = { id: userId, username: payload.username };
      return next();
    } catch {
      return next(new Error("Invalid or expired token."));
    }
  });

  io.on("connection", async (socket) => {
    const userId = socket.data.user.id;
    socket.join(`user:${userId}`);

    try {
      const convos = await pool.query(
        `
        SELECT conversation_id
        FROM conversation_participants
        WHERE user_id = $1
        `,
        [userId]
      );
      for (const row of convos.rows) {
        socket.join(`conversation:${row.conversation_id}`);
      }
    } catch (err) {
      console.error("Socket room join error:", err);
    }

    socket.on("conversation:join", async (conversationId, ack) => {
      const convId = parsePositiveInt(conversationId);
      if (!convId) {
        ack?.({ ok: false, error: "Invalid conversation ID." });
        return;
      }
      const allowed = await isConversationMember(convId, userId);
      if (!allowed) {
        ack?.({ ok: false, error: "Not a member of this conversation." });
        return;
      }
      socket.join(`conversation:${convId}`);
      ack?.({ ok: true });
    });

    socket.on("typing:start", async (conversationId) => {
      const convId = parsePositiveInt(conversationId);
      if (!convId) return;
      const allowed = await isConversationMember(convId, userId);
      if (!allowed) return;
      socket.to(`conversation:${convId}`).emit("typing:update", {
        conversationId: convId,
        userId,
        username: socket.data.user.username,
        isTyping: true,
      });
    });

    socket.on("typing:stop", async (conversationId) => {
      const convId = parsePositiveInt(conversationId);
      if (!convId) return;
      const allowed = await isConversationMember(convId, userId);
      if (!allowed) return;
      socket.to(`conversation:${convId}`).emit("typing:update", {
        conversationId: convId,
        userId,
        username: socket.data.user.username,
        isTyping: false,
      });
    });
  });

  return io;
}