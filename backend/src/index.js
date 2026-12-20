import http from "http";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import "dotenv/config";
import authRoutes from "./routes/authRoutes.js";
import conversationRoutes from "./routes/conversationRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import { initSocketServer } from "./socket/io.js";

const app = express();
const PORT = process.env.PORT || 3001;
const CLIENT_ORIGIN =  process.env.CLIENT_ORIGIN || "http://localhost:5173";

app.use(
  cors({
    origin: CLIENT_ORIGIN,
    credentials: true,
  })
);

app.use(express.json());
app.use(cookieParser());

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/conversations", conversationRoutes);

const httpServer = http.createServer(app);
const io = initSocketServer(httpServer,CLIENT_ORIGIN);
app.set("io",io);

app.listen(PORT, () => {
  console.log(`Listening on ${PORT}`);
});