import { IsInt, IsString, IsOptional } from "class-validator";

export class CreateCommentDto {

  @IsInt()
  task_id: number;

  @IsString()
  content: string;

  @IsOptional()
  @IsInt()
  reply_to?: number;
}