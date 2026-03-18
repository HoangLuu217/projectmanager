import { Request, Response, NextFunction } from 'express';
import * as path from 'path';
import * as fs from 'fs';
import { FileUploadService } from '../services/file-upload.service';

const UPLOAD_DIR = FileUploadService.getUploadDir();
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];

export interface MulterFile {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  size: number;
  destination: string;
  filename: string;
  path: string;
}

declare global {
  namespace Express {
    interface Request {
      file?: MulterFile;
    }
  }
}

export const uploadAvatar = (req: Request, res: Response, next: NextFunction) => {
  const contentType = req.headers['content-type'] || '';
  
  if (!contentType.includes('multipart/form-data')) {
    return res.status(400).json({ error: 'Content-Type must be multipart/form-data' });
  }

  const boundary = contentType.split('boundary=')[1];
  if (!boundary) {
    return res.status(400).json({ error: 'No boundary found' });
  }

  let data = Buffer.alloc(0);

  req.on('data', (chunk: Buffer) => {
    data = Buffer.concat([data, chunk]);

    if (data.length > MAX_FILE_SIZE) {
      req.pause();
      return res.status(413).json({ error: 'File size exceeds 5MB limit' });
    }
  });

  req.on('end', () => {
    try {
      console.log('Upload: Received data length:', data.length);
      
      const boundaryBuffer = Buffer.from(`--${boundary}`, 'utf-8');
      const parts: Buffer[] = [];
      let start = 0;
      
      // Split by boundary
      while (start < data.length) {
        const boundaryIndex = data.indexOf(boundaryBuffer, start);
        if (boundaryIndex === -1) break;
        
        const nextBoundaryIndex = data.indexOf(boundaryBuffer, boundaryIndex + boundaryBuffer.length);
        if (nextBoundaryIndex === -1) break;
        
        const part = data.slice(boundaryIndex + boundaryBuffer.length, nextBoundaryIndex);
        parts.push(part);
        start = nextBoundaryIndex;
      }

      console.log('Upload: Found', parts.length, 'parts');

      for (const part of parts) {
        const partStr = part.toString('utf-8', 0, Math.min(500, part.length));
        
        if (partStr.includes('filename=')) {
          // Extract headers
          const headerEndIndex = part.indexOf(Buffer.from('\r\n\r\n', 'utf-8'));
          if (headerEndIndex === -1) continue;
          
          const headers = part.slice(0, headerEndIndex).toString('utf-8');
          console.log('Upload: Headers:', headers);
          
          // Extract filename
          const filenameMatch = headers.match(/filename="([^"]+)"/);
          if (!filenameMatch) continue;
          const fileName = filenameMatch[1];
          
          // Extract content-type
          const contentTypeMatch = headers.match(/Content-Type:\s*([^\r\n]+)/i);
          const mimeType = contentTypeMatch ? contentTypeMatch[1].trim() : 'application/octet-stream';
          
          console.log('Upload: Filename:', fileName, 'MimeType:', mimeType);

          if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
            return res.status(400).json({ error: `Invalid file type: ${mimeType}. Only images allowed.` });
          }

          // Extract file data (after \r\n\r\n, before final \r\n)
          const fileDataStart = headerEndIndex + 4;
          let fileDataEnd = part.length;
          
          // Remove trailing \r\n if present
          if (part[part.length - 2] === 0x0d && part[part.length - 1] === 0x0a) {
            fileDataEnd = part.length - 2;
          }
          
          const fileBuffer = part.slice(fileDataStart, fileDataEnd);
          console.log('Upload: File buffer length:', fileBuffer.length);

          if (fileBuffer.length === 0) {
            return res.status(400).json({ error: 'File is empty' });
          }

          const ext = path.extname(fileName);
          const userId = req.user?.sub || 'unknown';
          const uniqueFileName = `user-${userId}${ext}`;
          const filePath = path.join(UPLOAD_DIR, uniqueFileName);

          console.log('Upload: Saving to:', filePath);
          fs.writeFileSync(filePath, fileBuffer);
          console.log('Upload: File saved successfully');

          req.file = {
            fieldname: 'avatar',
            originalname: fileName,
            encoding: '7bit',
            mimetype: mimeType,
            size: fileBuffer.length,
            destination: UPLOAD_DIR,
            filename: uniqueFileName,
            path: filePath
          };

          return next();
        }
      }

      return res.status(400).json({ error: 'No file found in request' });
    } catch (error) {
      console.error('Upload error:', error);
      return res.status(500).json({ error: 'File upload failed', details: error instanceof Error ? error.message : String(error) });
    }
  });

  req.on('error', (error) => {
    console.error('Request error:', error);
    return res.status(500).json({ error: 'Upload request failed' });
  });
};
