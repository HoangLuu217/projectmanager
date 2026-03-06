import 'reflect-metadata';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import * as dotenv from 'dotenv';
import { AppDataSource } from './config/database';
import authRoutes from './routes/auth.routes';
import userRoutes from './routes/user.routes';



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

// GitLab OAuth callback route (không có /api prefix để match với GitLab config)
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

// Health check
app.get('/health', (_, res) => res.json({ status: 'ok' }));



// Khởi động kết nối DB → rồi mới start server
AppDataSource.initialize()
  .then(() => {
    console.log(' Kết nối PostgreSQL thành công');
    app.listen(PORT, () => {
      console.log(` Server đang chạy tại http://localhost:${PORT}`);
    });
  })
  .catch((err: Error) => {
    console.error('Kết nối DB thất bại:', err.message);
    process.exit(1);
  });


