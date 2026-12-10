import bcryptjs from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool } from "../db/pool.js";

export async function register(req, res) {
  let { username, password, display_name, bio, avatar_url } = req.body ?? {};

  if (
    typeof username !== "string" ||
    typeof password !== "string" ||
    typeof display_name !== "string" ||
    !username.trim() ||
    !display_name.trim() ||
    password.length < 6
  ) {
    return res
      .status(400)
      .json({ error: "Username, Password (min 6 chars) & Display Name are required." });
  }

  username = username.trim().toLowerCase();
  display_name = display_name.trim();
  bio = bio === undefined || bio === null ? "" : String(bio).trim();
  avatar_url = typeof avatar_url === "string" ? avatar_url.trim() : "";

  try {
    const passwordHash = await bcryptjs.hash(password, 10);
    const sql = `
      INSERT INTO users (username, password_hash, display_name, bio, avatar_url)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, username, display_name, bio, avatar_url, created_at
    `;
    const values = [username, passwordHash, display_name, bio, avatar_url];
    const result = await pool.query(sql, values);
    const user = result.rows[0];

    const token = jwt.sign(
      { userId: user.id, username: user.username },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    return res.status(201).json({ token, user });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({ error: "Username already exists." });
    }
    console.error("Register error:", error);
    return res.status(500).json({ error: "Internal server error." });
  }
}

export async function login(req,res) {
   let {username,password} = req.body ?? {}
    try {

        if(typeof username !== "string" || typeof password !== "string"){
            return res.status(400).json({error:"Username and password are required."});
        }
        
        username = username.trim().toLowerCase();
        if (!username || !password) {
            return res.status(400).json({ error: "Username and password are required." });
        }
        
        const sql = `SELECT id,username,password_hash, display_name,bio,avatar_url,created_at
                    FROM users WHERE username = $1`;
        
        const result = await pool.query(sql,[username]);
        const user = result.rows[0];

        if (!user) {
            return res.status(401).json({ error: "Invalid credentials." });
        }
        
        const isMatch = await bcryptjs.compare(password,user.password_hash);
        if (!isMatch) {
            return res.status(401).json({ error: "Invalid credentials." });
        }

        const token = jwt.sign(
            {userId:user.id, username:user.username},
            process.env.JWT_SECRET,
            {expiresIn:"7d"}
        )

        const { password_hash, ...safeUser } = user;
        return res.status(200).json({ token, user: safeUser });
    } catch (error) {
        console.error("Login error:", error);
        return res.status(500).json({ error: "Internal server error." });
    }
    
}

export async function getMe(req, res){
    const userId = req.user?.id;
    if (!userId) {
        return res.status(401).json({ error: "Authorization required." });
    }
    
    try {
        const sql = `SELECT id, username, display_name, bio, avatar_url, created_at FROM users WHERE id = $1`
        const result = await pool.query(sql,[userId]);
        const user = result.rows[0]
       
        if(!user){
          return res.status(404).json({ error: "User not found." });
        }

        return res.status(200).json({ user })
    } catch (error) {
        console.error("GetMe error:", error);
        return res.status(500).json({ error: "Internal server error." });
    }

}