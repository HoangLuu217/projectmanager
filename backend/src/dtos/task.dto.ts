import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
} from "class-validator";
import { TaskPriority, TaskStatus } from "../models/task.model";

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
  @IsInt()
  sprint_id: number | null;
}