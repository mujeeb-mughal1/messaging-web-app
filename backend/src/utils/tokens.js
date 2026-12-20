import crypto from "crypto";
import jwt from "jsonwebtoken";

const REFRESH_COOKIE_NAME = "refreshToken";
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function getAccessSecret() {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is required.");
  }
  return process.env.JWT_SECRET;
}

function getRefreshSecret() {
  if (!process.env.REFRESH_TOKEN_SECRET) {
    throw new Error("REFRESH_TOKEN_SECRET is required.");
  }
  return process.env.REFRESH_TOKEN_SECRET;
}

export function signAccessToken(user) {
  return jwt.sign(
    { userId: user.id, username: user.username },
    getAccessSecret(),
    { expiresIn: "15m" }
  );
}

export function generateRefreshToken() {
  const randomPart = crypto.randomBytes(48).toString("hex");
  const signature = crypto
    .createHmac("sha256", getRefreshSecret())
    .update(randomPart)
    .digest("hex");

  return `${randomPart}.${signature}`;
}

export function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function getRefreshExpiryDate() {
  return new Date(Date.now() + REFRESH_TTL_MS);
}

export function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/auth",
    maxAge: REFRESH_TTL_MS,
  });
}

export function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/auth",
  });
}

export function getRefreshCookieName() {
  return REFRESH_COOKIE_NAME;
}