import { Router } from "express";
import { getUsers, updateProfile } from "../controllers/userController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = Router();

router.get("/", requireAuth, getUsers);
router.patch("/me", requireAuth, updateProfile);

export default router;