import 'reflect-metadata';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import * as dotenv from 'dotenv';
import { AppDataSource } from './config/database';
import authRoutes from './routes/auth.routes';
import userRoutes from './routes/user.routes';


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


