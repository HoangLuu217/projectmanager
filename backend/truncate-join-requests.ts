import { AppDataSource } from './src/config/database';

async function truncateJoinRequests() {
  try {
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
    }

    console.log('🗑️  Đang xóa dữ liệu bảng join_requests...');
    await AppDataSource.query('TRUNCATE TABLE "join_requests" CASCADE');
    console.log('✅ Xóa thành công!');

    await AppDataSource.destroy();
    process.exit(0);
  } catch (error) {
    console.error('❌ Lỗi:', error);
    process.exit(1);
  }
}

truncateJoinRequests();
