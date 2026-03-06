 import axios from 'axios';
import { AppDataSource } from '../config/database';
import { GitlabCommit } from '../models/gitlab-commit.model';
import { GitlabConfig } from '../models/gitlab-config.model';
import { GitlabMergeRequest, MergeRequestStatus } from '../models/gitlab-merge-request.model';
import { GitlabPipeline, PipelineStatus } from '../models/gitlab-pipeline.model';

const gitlabApiBaseUrl =
	process.env.GITLAB_API_BASE_URL ?? `${process.env.GITLAB_BASE_URL ?? 'https://gitlab.com'}/api/v4`;
 
 type GitlabTokenResponse = {
     access_token: string;
     token_type: string;
     expires_in?: number;
     refresh_token?: string;
     scope?: string;
     created_at?: number;
 };
 
 type GitlabUserResponse = {
     id: number;
     name: string;
     username: string;
     email: string;
     avatar_url: string | null;
 };
 
 class GitlabService {
     private readonly baseUrl = process.env.GITLAB_BASE_URL ?? 'https://gitlab.com';
     private readonly apiBaseUrl = process.env.GITLAB_API_BASE_URL ?? `${this.baseUrl}/api/v4`;
 
     private get clientId(): string {
         const clientId = process.env.GITLAB_CLIENT_ID;
         if (!clientId) {
             throw new Error('GITLAB_CLIENT_ID is not configured');
         }
         return clientId;
     }
 
     private get clientSecret(): string {
         const clientSecret = process.env.GITLAB_CLIENT_SECRET;
         if (!clientSecret) {
             throw new Error('GITLAB_CLIENT_SECRET is not configured');
         }
         return clientSecret;
     }
 
     private get redirectUri(): string {
         const redirectUri = process.env.GITLAB_CALLBACK_URL;
         if (!redirectUri) {
             throw new Error('GITLAB_CALLBACK_URL is not configured');
         }
         return redirectUri;
     }
 
     getAuthorizationUrl(state?: string): string {
         const authorizeUrl = new URL('/oauth/authorize', this.baseUrl);
         authorizeUrl.searchParams.set('client_id', this.clientId);
         authorizeUrl.searchParams.set('redirect_uri', this.redirectUri);
         authorizeUrl.searchParams.set('response_type', 'code');
         authorizeUrl.searchParams.set('scope', 'read_user');
         if (state) {
             authorizeUrl.searchParams.set('state', state);
         }
         return authorizeUrl.toString();
     }
 
     async exchangeCodeForToken(code: string): Promise<GitlabTokenResponse> {
         const tokenUrl = new URL('/oauth/token', this.baseUrl).toString();
         const params = new URLSearchParams({
             client_id: this.clientId,
             client_secret: this.clientSecret,
             code,
             grant_type: 'authorization_code',
             redirect_uri: this.redirectUri,
         });
 
         const response = await axios.post<GitlabTokenResponse>(tokenUrl, params, {
             headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
         });
 
         return response.data;
     }
 
     async fetchUser(accessToken: string): Promise<GitlabUserResponse> {
         const response = await axios.get<GitlabUserResponse>(`${this.apiBaseUrl}/user`, {
             headers: { Authorization: `Bearer ${accessToken}` },
         });
 
         return response.data;
     }
 }
 
 export const gitlabService = new GitlabService();

async function getConfig(projectId: number): Promise<GitlabConfig> {
	const repo = AppDataSource.getRepository(GitlabConfig);
	const config = await repo.findOneBy({ project_id: projectId });
	if (!config) {
		throw new Error(`Không tìm thấy GitLab config cho project ${projectId}`);
	}
	return config;
}

export async function syncCommits(projectId: number): Promise<number> {
	const config = await getConfig(projectId);
	const { data } = await axios.get(
		`${gitlabApiBaseUrl}/projects/${config.repo_id}/repository/commits`,
		{ headers: { 'PRIVATE-TOKEN': config.access_token } }
	);

	const repo = AppDataSource.getRepository(GitlabCommit);
	let saved = 0;
	for (const item of data) {
		const exists = await repo.findOneBy({ commit_hash: item.id });
		if (exists) {
			continue;
		}
		await repo.save({
			gitlab_config_id: config.id,
			commit_hash: item.id,
			message: item.message,
			committed_at: new Date(item.committed_date),
		});
		saved++;
	}
	return saved;
}

export async function syncMergeRequests(projectId: number): Promise<number> {
	const config = await getConfig(projectId);
	const { data } = await axios.get(
		`${gitlabApiBaseUrl}/projects/${config.repo_id}/merge_requests`,
		{ headers: { 'PRIVATE-TOKEN': config.access_token } }
	);

	const repo = AppDataSource.getRepository(GitlabMergeRequest);
	let saved = 0;
	const statusMap: Record<string, MergeRequestStatus> = {
		opened: MergeRequestStatus.OPEN,
		merged: MergeRequestStatus.MERGED,
		closed: MergeRequestStatus.CLOSED,
	};

	for (const item of data) {
		await repo.save({
			gitlab_config_id: config.id,
			title: item.title,
			status: statusMap[item.state] ?? MergeRequestStatus.OPEN,
			merged_at: item.merged_at ? new Date(item.merged_at) : null,
		});
		saved++;
	}
	return saved;
}

export async function syncPipelines(projectId: number): Promise<number> {
	const config = await getConfig(projectId);
	const { data } = await axios.get(
		`${gitlabApiBaseUrl}/projects/${config.repo_id}/pipelines`,
		{ headers: { 'PRIVATE-TOKEN': config.access_token } }
	);

	const repo = AppDataSource.getRepository(GitlabPipeline);
	let saved = 0;
	const statusMap: Record<string, PipelineStatus> = {
		success: PipelineStatus.SUCCESS,
		failed: PipelineStatus.FAILED,
		running: PipelineStatus.RUNNING,
	};

	for (const item of data) {
		if (!statusMap[item.status]) {
			continue;
		}
		await repo.save({
			gitlab_config_id: config.id,
			status: statusMap[item.status],
			coverage: item.coverage ? parseFloat(item.coverage) : null,
			duration_seconds: item.duration ?? null,
		});
		saved++;
	}
	return saved;
}

export async function syncAll(projectId: number) {
	const [commits, mrs, pipelines] = await Promise.all([
		syncCommits(projectId),
		syncMergeRequests(projectId),
		syncPipelines(projectId),
	]);

	const repo = AppDataSource.getRepository(GitlabConfig);
	await repo.update({ project_id: projectId }, { last_synced_at: new Date() });
	return { commits, mrs, pipelines };
}

export async function getCommits(projectId: number) {
	const config = await getConfig(projectId);
	return AppDataSource.getRepository(GitlabCommit).find({
		where: { gitlab_config_id: config.id },
		order: { committed_at: 'DESC' },
	});
}

export async function getMergeRequests(projectId: number) {
	const config = await getConfig(projectId);
	return AppDataSource.getRepository(GitlabMergeRequest).find({
		where: { gitlab_config_id: config.id },
		order: { created_at: 'DESC' },
	});
}

export async function getPipelines(projectId: number) {
	const config = await getConfig(projectId);
	return AppDataSource.getRepository(GitlabPipeline).find({
		where: { gitlab_config_id: config.id },
		order: { ran_at: 'DESC' },
	});
}