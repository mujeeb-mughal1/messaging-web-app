import { Router } from "express";
import {
  createOrGetDirectConversation,
  createGroupConversation,
  getMyConversations,
} from "../controllers/conversationController.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import messageRoutes from "./messageRoutes.js";

const router = Router();

router.get("/", requireAuth, getMyConversations);
router.post("/direct", requireAuth, createOrGetDirectConversation);
router.post("/group", requireAuth, createGroupConversation);
router.use("/:conversationId/messages", messageRoutes);

export default router;