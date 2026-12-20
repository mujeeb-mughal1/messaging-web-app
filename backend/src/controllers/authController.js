import bcryptjs from "bcryptjs";
import { pool } from "../db/pool.js";
import {
  clearRefreshCookie,
  generateRefreshToken,
  getRefreshCookieName,
  getRefreshExpiryDate,
  hashToken,
  setRefreshCookie,
  signAccessToken,
} from "../utils/tokens.js";

function hasAuthSecrets() {
  return Boolean(process.env.JWT_SECRET && process.env.REFRESH_TOKEN_SECRET);
}

async function issueSessionTokens(client, user, res) {
  const accessToken = signAccessToken(user);
  const refreshToken = generateRefreshToken();
  const tokenHash = hashToken(refreshToken);
  const expiresAt = getRefreshExpiryDate();

  await client.query(
    `
    INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
    VALUES ($1, $2, $3)
    `,
    [user.id, tokenHash, expiresAt]
  );

  setRefreshCookie(res, refreshToken);
  return accessToken;
}

export async function register(req, res) {
  if (!hasAuthSecrets()) {
    console.error("JWT_SECRET and REFRESH_TOKEN_SECRET are required.");
    return res
      .status(500)
      .json({ error: "Server authentication misconfigured." });
  }

  let { username, password, display_name, bio, avatar_url } = req.body ?? {};

  if (
    typeof username !== "string" ||
    typeof password !== "string" ||
    typeof display_name !== "string" ||
    !username.trim() ||
    !display_name.trim() ||
    password.length < 6
  ) {
    return res.status(400).json({
      error: "Username, Password (min 6 chars) & Display Name are required.",
    });
  }

  username = username.trim().toLowerCase();
  display_name = display_name.trim();
  bio = bio === undefined || bio === null ? "" : String(bio).trim();
  avatar_url = typeof avatar_url === "string" ? avatar_url.trim() : "";

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const passwordHash = await bcryptjs.hash(password, 12);
    const sql = `
      INSERT INTO users (username, password_hash, display_name, bio, avatar_url)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, username, display_name, bio, avatar_url, created_at
    `;
    const result = await client.query(sql, [
      username,
      passwordHash,
      display_name,
      bio,
      avatar_url,
    ]);
    const user = result.rows[0];

    const accessToken = await issueSessionTokens(client, user, res);

    await client.query("COMMIT");

    return res.status(201).json({ accessToken, user });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (error.code === "23505") {
      return res.status(409).json({ error: "Username already exists." });
    }
    console.error("Register error:", error);
    return res.status(500).json({ error: "Internal server error." });
  } finally {
    client.release();
  }
}

export async function login(req, res) {
  if (!hasAuthSecrets()) {
    console.error("JWT_SECRET and REFRESH_TOKEN_SECRET are required.");
    return res
      .status(500)
      .json({ error: "Server authentication misconfigured." });
  }

  let { username, password } = req.body ?? {};

  if (typeof username !== "string" || typeof password !== "string") {
    return res
      .status(400)
      .json({ error: "Username and password are required." });
  }

  username = username.trim().toLowerCase();
  if (!username || !password) {
    return res
      .status(400)
      .json({ error: "Username and password are required." });
  }

  const client = await pool.connect();

  try {
    const sql = `
      SELECT id, username, password_hash, display_name, bio, avatar_url, created_at
      FROM users
      WHERE username = $1
    `;
    const result = await client.query(sql, [username]);
    const user = result.rows[0];

    if (!user) {
      return res.status(401).json({ error: "Invalid credentials." });
    }

    const isMatch = await bcryptjs.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ error: "Invalid credentials." });
    }

    await client.query("BEGIN");
    const accessToken = await issueSessionTokens(client, user, res);
    await client.query("COMMIT");

    const { password_hash, ...safeUser } = user;
    return res.status(200).json({ accessToken, user: safeUser });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Login error:", error);
    return res.status(500).json({ error: "Internal server error." });
  } finally {
    client.release();
  }
}

export async function refreshSession(req, res) {
  if (!hasAuthSecrets()) {
    console.error("JWT_SECRET and REFRESH_TOKEN_SECRET are required.");
    return res
      .status(500)
      .json({ error: "Server authentication misconfigured." });
  }

  const cookieName = getRefreshCookieName();
  const rawRefreshToken = req.cookies?.[cookieName];

  if (!rawRefreshToken || typeof rawRefreshToken !== "string") {
    return res.status(401).json({ error: "Refresh token required." });
  }

  const tokenHash = hashToken(rawRefreshToken);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const tokenResult = await client.query(
      `
      SELECT id, user_id, expires_at, revoked_at
      FROM refresh_tokens
      WHERE token_hash = $1
      FOR UPDATE
      `,
      [tokenHash]
    );

    const record = tokenResult.rows[0];

    if (!record) {
      await client.query("COMMIT");
      clearRefreshCookie(res);
      return res.status(401).json({ error: "Invalid refresh token." });
    }

    if (record.revoked_at) {
      await client.query(
        `
        UPDATE refresh_tokens
        SET revoked_at = NOW()
        WHERE user_id = $1 AND revoked_at IS NULL
        `,
        [record.user_id]
      );
      await client.query("COMMIT");
      clearRefreshCookie(res);
      return res.status(401).json({ error: "Refresh token reuse detected." });
    }

    if (new Date(record.expires_at) <= new Date()) {
      await client.query(
        `UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1`,
        [record.id]
      );
      await client.query("COMMIT");
      clearRefreshCookie(res);
      return res.status(401).json({ error: "Refresh token expired." });
    }

    const userResult = await client.query(
      `
      SELECT id, username, display_name, bio, avatar_url, created_at
      FROM users
      WHERE id = $1
      `,
      [record.user_id]
    );

    const user = userResult.rows[0];
    if (!user) {
      await client.query("ROLLBACK");
      clearRefreshCookie(res);
      return res.status(401).json({ error: "User no longer exists." });
    }

    await client.query(
      `UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1`,
      [record.id]
    );

    const accessToken = await issueSessionTokens(client, user, res);

    await client.query("COMMIT");

    return res.status(200).json({ accessToken, user });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("RefreshSession error:", error);
    return res.status(500).json({ error: "Internal server error." });
  } finally {
    client.release();
  }
}

export async function logout(req, res) {
  const cookieName = getRefreshCookieName();
  const rawRefreshToken = req.cookies?.[cookieName];

  try {
    if (rawRefreshToken && typeof rawRefreshToken === "string") {
      const tokenHash = hashToken(rawRefreshToken);
      await pool.query(
        `
        UPDATE refresh_tokens
        SET revoked_at = NOW()
        WHERE token_hash = $1 AND revoked_at IS NULL
        `,
        [tokenHash]
      );
    }

    clearRefreshCookie(res);
    return res.status(200).json({ message: "Logged out." });
  } catch (error) {
    console.error("Logout error:", error);
    return res.status(500).json({ error: "Internal server error." });
  }
}

export async function getMe(req, res) {
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ error: "Authorization required." });
  }

  try {
    const sql = `
      SELECT id, username, display_name, bio, avatar_url, created_at
      FROM users
      WHERE id = $1
    `;
    const result = await pool.query(sql, [userId]);
    const user = result.rows[0];

    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    return res.status(200).json({ user });
  } catch (error) {
    console.error("GetMe error:", error);
    return res.status(500).json({ error: "Internal server error." });
  }
}