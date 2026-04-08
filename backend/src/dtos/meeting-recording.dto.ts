export class MeetingRecordingResponseDto {
  id: number;
  meeting_id: number;
  status: string;
  file_url: string | null;
  storage_provider: string;
  file_size_bytes: number | null;
  duration_seconds: number | null;
  started_at: Date | null;
  completed_at: Date | null;
  download_count: number;
  thumbnail_url: string | null;
  is_public: boolean;
  created_at: Date;
  updated_at: Date;
}

export class CreateRecordingDto {
  meeting_id: number;
  is_public?: boolean;
}

export class UpdateRecordingPublicDto {
  is_public: boolean;
}
