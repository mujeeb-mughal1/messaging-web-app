import { register, login, getMe } from "../controllers/authController.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import {Router} from "express";
const router = Router();


router.post("/register",register);
router.post("/login",login);
router.get("/me",requireAuth,getMe);

export default router;