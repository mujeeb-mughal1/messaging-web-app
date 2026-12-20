import jwt from "jsonwebtoken";

export function requireAuth(req, res, next) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    console.error("JWT_SECRET is required.");
    return res
      .status(500)
      .json({ error: "Server authentication misconfigured." });
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Authorization required." });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: "Authorization required." });
  }

  try {
    const payload = jwt.verify(token, secret);
    req.user = { id: payload.userId, username: payload.username };
    return next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token." });
  }
}