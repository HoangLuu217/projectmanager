import 'reflect-metadata';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { createServer } from 'http';
import { Server } from 'socket.io';

import { AppDataSource } from './config/database';
import authRoutes from './routes/auth.routes';
import userRoutes from './routes/user.routes';
import projectRoutes from './routes/project.routes';
import invitationRoutes from './routes/invitation.routes';
import sprintRoutes from './routes/sprint.routes';
import commentRoutes from './routes/task-comment.routes';
import taskRoutes from './routes/task.routes';
import teamRoutes from './routes/team.routes';
import gitlabRoutes from './routes/gitlab.routes';
import notificationRoutes from './routes/notification.routes';
import meetingRoutes from './routes/meeting.routes';
import { initNotificationSocket } from './socket/notification.socket';
import { initTeamRealtimeSocket } from './socket/team-realtime.socket';
import { User, UserRole } from './models/user.model';
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const httpServer = createServer(app);

/* ================= MIDDLEWARE ================= */

app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
app.use(express.json());

// Serve static files from uploads directory
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

/* ================= ROUTES ================= */

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api', invitationRoutes);
app.use('/api/sprints', sprintRoutes);
app.use('/api/comments', commentRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/gitlab', gitlabRoutes);
app.use('/api/meetings', meetingRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api', teamRoutes);  // Keep this after specific routes to avoid auth blocking unrelated /api endpoints

/* ================= HEALTH CHECK ================= */

app.get('/auth/gitlab/callback', (req, res) => {
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  if (!code) {
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    res.redirect(`${frontendUrl}/login?error=Missing code`);
    return;
  }
  
  // Forward request to auth controller
  import('./controllers/auth.controller').then(({ authController }) => {
    authController.gitlabCallback(req, res);
  }).catch((err) => {
    console.error('GitLab callback error:', err);
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    res.redirect(`${frontendUrl}/login?error=Internal error`);
  });
});


app.get('/health', (_, res) => res.json({ status: 'ok' }));
app.get('/', (_, res) => res.status(200).json({ status: 'ok' }));

/* ================= DATABASE ================= */

AppDataSource.initialize()
  .then(async () => {
    console.log('✅ Kết nối PostgreSQL thành công');

    // Run pending migrations
    try {
      const migrations = await AppDataSource.runMigrations();
      if (migrations.length > 0) {
        console.log(`✅ Chạy ${migrations.length} migrations mới`);
      }
    } catch (err) {
      console.warn('⚠️ Migration warning:', err instanceof Error ? err.message : String(err));
    }

    const seedAdmin = async () => {
      const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
      if (!adminEmail) {
        return;
      }

      const adminName = (process.env.ADMIN_NAME || adminEmail).trim();
      const userRepo = AppDataSource.getRepository(User);
      const existing = await userRepo.findOne({ where: { email: adminEmail } });

      if (existing) {
        let changed = false;
        if (existing.role !== UserRole.ADMIN) {
          existing.role = UserRole.ADMIN;
          changed = true;
        }
        if (!existing.full_name || existing.full_name === existing.email) {
          existing.full_name = adminName;
          changed = true;
        }
        if (!existing.is_active) {
          existing.is_active = true;
          changed = true;
        }

        if (changed) {
          await userRepo.save(existing);
        }
        return;
      }

      const created = userRepo.create({
        email: adminEmail,
        full_name: adminName,
        avatar_url: null,
        role: UserRole.ADMIN,
        is_active: true,
      });
      await userRepo.save(created);
    };

    seedAdmin().catch((error) => {
      console.error('❌ Seed admin thất bại:', error);
    });

    const io = new Server(httpServer, {
      cors: {
        origin: process.env.FRONTEND_URL || 'http://localhost:5173',
        credentials: true,
      },
    });
    initNotificationSocket(io);
    initTeamRealtimeSocket(io);

    httpServer.listen(PORT, () => {
      console.log(`🚀 Server chạy tại http://localhost:${PORT}`);
    });
  })
  .catch((err: Error) => {
    console.error('❌ Kết nối DB thất bại:', err.message);
    process.exit(1);
  });