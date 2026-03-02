import { IsInt, IsString } from "class-validator";

export class CreateCommentDto {

  @IsInt()
  task_id: number;

  @IsString()
  content: string;
}