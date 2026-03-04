<<<<<<< backend/src/index.ts
import 'reflect-metadata';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import * as dotenv from 'dotenv';
import { AppDataSource } from './config/database';
import authRoutes from './routes/auth.routes';
import userRoutes from './routes/user.routes';
import teamRoutes from './routes/team.routes';

import "reflect-metadata";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import * as dotenv from "dotenv";


import { AppDataSource } from "./config/database";

import authRoutes from "./routes/auth.routes";
import userRoutes from "./routes/user.routes";
import sprintRoutes from "./routes/sprint.routes";
import commentRoutes from "./routes/task-comment.routes";
//import đường dẫn đến cho gitlab routes
import taskRoutes from "./routes/task.routes";
import teamRoutes from "./routes/team.routes";
import gitlabRoutes from "./routes/gitlab.routes";
import notificationRoutes from "./routes/notification.routes";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;


app.use(helmet());
app.use(cors({ 
  origin: process.env.FRONTEND_URL,
  credentials: true 
}));
app.use(express.json());
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api', teamRoutes);

/* ================= MIDDLEWARE ================= */


app.use(helmet());
app.use(
  cors({
    origin: process.env.FRONTEND_URL,
    credentials: true,
  })
);
app.use(express.json());

/* ================= ROUTES ================= */

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/sprints", sprintRoutes);
app.use("/api/comments", commentRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/teams", teamRoutes);
app.use("/api/gitlab", gitlabRoutes);
app.use("/api/notifications", notificationRoutes);

/* ================= HEALTH CHECK ================= */

app.get("/health", (_, res) =>
  res.json({ status: "ok" })
);

/* ================= DATABASE ================= */



// Khởi động kết nối DB → rồi mới start server
AppDataSource.initialize()
  .then(() => {
    console.log(" Kết nối PostgreSQL thành công");

    app.listen(PORT, () => {
      console.log(
        ` Server chạy tại http://localhost:${PORT}`
      );
    });
  })
  .catch((err: Error) => {
    console.error(" Kết nối DB thất bại:", err.message);
    process.exit(1);
  });