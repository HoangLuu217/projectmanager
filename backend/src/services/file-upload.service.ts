import * as fs from 'fs';
import * as path from 'path';

const UPLOAD_DIR = path.join(__dirname, '../../uploads/avatars');

// Ensure upload directory exists
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

export class FileUploadService {
  static deleteOldAvatar(userId: number, excludeFilename?: string): void {
    try {
      const files = fs.readdirSync(UPLOAD_DIR);
      const userFiles = files.filter(file => 
        file.startsWith(`user-${userId}.`) || file.startsWith(`user-${userId}-`)
      );
      
      userFiles.forEach(file => {
        // Don't delete the file we just uploaded
        if (excludeFilename && file === excludeFilename) {
          return;
        }
        
        const filePath = path.join(UPLOAD_DIR, file);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
          console.log('Deleted old avatar:', file);
        }
      });
    } catch (error) {
      console.error('Error deleting old avatar:', error);
    }
  }

  static getUploadDir(): string {
    return UPLOAD_DIR;
  }
}
