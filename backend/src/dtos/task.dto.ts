import { IsEnum, IsInt, IsOptional, IsString } from "class-validator";
import { TaskStatus } from "../models/task.model";

export class CreateTaskDto {

  @IsInt()
  project_id: number;

  @IsOptional()
  @IsInt()
  sprint_id?: number;

  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;
}

export class UpdateTaskDto {

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(TaskStatus)
  status?: TaskStatus;
}