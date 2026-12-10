import {pool} from '../db/pool.js';

function escapeLikePattern(value) {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function getUsers(req,res){
    const currentUserId = req.user.id;
    const search = typeof req.query.search === "string" ? req.query.search.trim():"";
    try {
        let sql = `SELECT id,username,display_name,bio,avatar_url,last_seen_at,created_at
                    FROM users
                    WHERE id!=$1`;

        const params = [currentUserId];
       
        if (search) {
        sql += ` AND (username ILIKE $2 ESCAPE '\\' OR display_name ILIKE $2 ESCAPE '\\')`;
        params.push(`%${escapeLikePattern(search)}%`);
        
        }

        sql+=` ORDER BY display_name ASC,id ASC`;

        const result = await pool.query(sql,params);

        return res.status(200).json({users:result.rows});
    } catch (error) {
        console.error("GetUsers error:", error);
        return res.status(500).json({ error: "Internal server error." });
    }
}


export async function updateProfile(req,res){
    const userId = req.user.id;
    const {display_name, bio, avatar_url} = req.body??{};

    const updates = [];
    const params = [];
    let paramIndex =1;

    if(display_name !==  undefined){
        if(typeof display_name !== "string" || !display_name.trim()){
            return res.status(400).json({error:"Display name cannot be empty."});
        }
        updates.push(`display_name = $${paramIndex++}`);
        params.push(display_name.trim());
    }
    if(bio !== undefined){
        if(typeof bio  !== "string"){
            return res.status(400).json({ error: "Bio must be a string." });
        }
        updates.push(`bio = $${paramIndex++}`);
        params.push(bio.trim());
    }
   
    if (avatar_url !== undefined) {
         if (typeof avatar_url !== "string") {
            return res.status(400).json({ error: "Avatar URL must be a string." });
        }
        updates.push(`avatar_url = $${paramIndex++}`);
        params.push(avatar_url.trim());
    }  

    if(updates.length === 0){
        return res.status(400).json({ error: "Provide at least one profile field to update." });
    }

    params.push(userId);
    try {
        const sql =` UPDATE users SET ${updates.join(", ")} 
                    WHERE id=$${paramIndex} RETURNING id, username, display_name, bio, avatar_url, last_seen_at, created_at`
    
    const result = await pool.query(sql, params);
    
    if (!result.rows[0]) {
      return res.status(404).json({ error: "User not found." });
    }

    return res.status(200).json({ user: result.rows[0] });
    
    } catch (error) {
        console.error("UpdateProfile error:", error);
        return res.status(500).json({ error: "Internal server error." });
    }
}