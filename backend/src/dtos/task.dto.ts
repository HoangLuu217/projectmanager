import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
} from "class-validator";
import { TaskPriority, TaskStatus } from "../models/task.model";

export class CreateTaskDto {

  @IsUUID()
  project_id: string;

  @IsOptional()
  @IsUUID()
  sprint_id?: string;

  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(TaskPriority)
  priority?: TaskPriority;
}

export class ChangeStatusDto {

  @IsEnum(TaskStatus)
  status: TaskStatus;
}

export class MoveSprintDto {

  @IsOptional()
  @IsUUID()
  sprint_id: string | null;
}

export class UpdateTaskDto {

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(TaskPriority)
  priority?: TaskPriority;

  @IsOptional()
  @IsEnum(TaskStatus)
  status?: TaskStatus;

  @IsOptional()
  @IsInt()
  assigned_to?: number;

  @IsOptional()
  @IsString()
  due_date?: string;
}