// Team DTOs
export interface CreateTeamDto {
  name: string;
}

export interface UpdateTeamDto {
  name?: string;
  project_id?: number; // Để verify team thuộc đúng project
}

// Team Member DTOs
export interface AddTeamMemberDto {
  user_id: number;
}
