import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
} from "class-validator";

export class CreateSprintDto {

  @IsInt()
  project_id: number;

  @IsOptional()
  @IsInt()
  team_id?: number;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  goal?: string;

  @IsOptional()
  @IsDateString()
  start_date?: string;

  @IsOptional()
  @IsDateString()
  end_date?: string;
}

export class UpdateSprintDto {

  @IsOptional()
  @IsInt()
  team_id?: number;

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
  @IsString()
  status?: string;
}