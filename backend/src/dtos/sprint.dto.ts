import { IsDateString, IsEnum, IsInt, IsOptional, IsString } from "class-validator";
import { SprintStatus } from "../models/sprint.model";

export class CreateSprintDto {

  @IsInt()
  project_id: number;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  goal?: string;

  @IsDateString()
  start_date: string;

  @IsDateString()
  end_date: string;
}

export class UpdateSprintDto {

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  goal?: string;

  @IsOptional()
  @IsDateString()
  start_date?: string;

  @IsOptional()
  @IsDateString()
  end_date?: string;

  @IsOptional()
  @IsEnum(SprintStatus)
  status?: SprintStatus;
}