import {
IsEnum,
IsInt,
IsOptional,
IsString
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

@IsOptional()
@IsInt()
assigned_to?: number | null;

@IsOptional()
@IsString()
due_date?: string | null;

@IsOptional()
@IsString()
gitlab_mr_url?: string | null;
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

@IsOptional()
@IsString()
gitlab_mr_url?: string | null;
}
