 import axios from 'axios';
import { AppDataSource } from '../config/database';
import { GitlabCommit } from '../models/gitlab-commit.model';
import { GitlabConfig } from '../models/gitlab-config.model';
import { GitlabMergeRequest, MergeRequestStatus } from '../models/gitlab-merge-request.model';
import { GitlabPipeline, PipelineStatus } from '../models/gitlab-pipeline.model';
import { ProjectMember, ProjectRole } from '../models/project-member.model';
import { ProjectActivity } from '../models/project-activity.model';
import { Notification, NotificationRefTable, NotificationType } from '../models/notification.model';
import { AuthProvider, UserProvider } from '../models/user-provider.model';
import { Vulnerability,VulnerabilityScanner,VulnerabilitySeverity, VulnerabilityStatus } from '../models/vulnerability.model';
import { notificationService } from './notification.service';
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

type CreateGitlabProjectPayload = {
	name: string;
	description?: string;
	visibility?: 'private' | 'internal' | 'public';
	initialize_with_readme?: boolean;
};

type CreateGitlabProjectResponse = {
	id: number;
	web_url: string;
	name: string;
	description: string | null;
};

type CreateProjectAccessTokenPayload = {
	name: string;
	scopes: string[];
	access_level: number;
	expires_at?: string;
};

type CreateProjectAccessTokenResponse = {
	token?: string;
	name?: string;
	expires_at?: string | null;
};

type ProjectAccessTokenOptions = {
	scopes?: string[];
	access_level?: number;
	expires_days?: number | null;
};

type GitlabProjectWebhook = {
	id: number;
	url: string;
	push_events: boolean;
	merge_requests_events: boolean;
	pipeline_events: boolean;
	enable_ssl_verification: boolean;
	created_at?: string;
};

type CreateGitlabWebhookPayload = {
	url: string;
	token: string;
	enable_ssl_verification: boolean;
	[key: string]: unknown;
};

type ProjectWebhookCreateOptions = {
	name?: string;
	triggers?: Partial<Record<keyof typeof allWebhookEventsPayload, boolean>>;
};

type ProjectWebhookUpdateOptions = ProjectWebhookCreateOptions;

const allWebhookEventsPayload: Record<string, boolean> = {
	push_events: true,
	tag_push_events: true,
	issues_events: true,
	confidential_issues_events: true,
	work_item_events: true,
	confidential_work_item_events: true,
	merge_requests_events: true,
	note_events: true,
	confidential_note_events: true,
	job_events: true,
	pipeline_events: true,
	wiki_page_events: true,
	deployment_events: true,
	feature_flag_events: true,
	releases_events: true,
	milestone_events: true,
	emoji_events: true,
	resource_access_token_events: true,
};

const compatibleWebhookEventsPayload: Record<string, boolean> = {
	push_events: true,
	tag_push_events: true,
	issues_events: true,
	confidential_issues_events: true,
	merge_requests_events: true,
	note_events: true,
	confidential_note_events: true,
	job_events: true,
	pipeline_events: true,
	wiki_page_events: true,
	deployment_events: true,
	releases_events: true,
};

function getAxiosErrorMessage(error: unknown): string {
	const axiosError = error as any;
	const status = axiosError?.response?.status;
	const data = axiosError?.response?.data;

	if (!status) {
		return axiosError?.message ?? 'Unknown GitLab API error';
	}

	let details = '';
	if (typeof data === 'string') {
		details = data;
	} else if (data?.message) {
		details = typeof data.message === 'string' ? data.message : JSON.stringify(data.message);
	} else if (data?.error) {
		details = String(data.error);
	} else {
		details = JSON.stringify(data ?? {});
	}

	return `GitLab API error (${status}): ${details}`;
}

export class GitlabSyncError extends Error {
	statusCode: number;
	code: string;

	constructor(message: string, statusCode = 500, code = 'GITLAB_SYNC_ERROR') {
		super(message);
		this.name = 'GitlabSyncError';
		this.statusCode = statusCode;
		this.code = code;
	}
}
 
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
		authorizeUrl.searchParams.set('scope', 'read_user api');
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

	async createProject(
		accessToken: string,
		payload: CreateGitlabProjectPayload,
	): Promise<CreateGitlabProjectResponse> {
		try {
			const response = await axios.post<CreateGitlabProjectResponse>(
				`${this.apiBaseUrl}/projects`,
				payload,
				{
					headers: { Authorization: `Bearer ${accessToken}` },
				},
			);

			return response.data;
		} catch (error: unknown) {
			throw new Error(getAxiosErrorMessage(error));
		}
	}

	async createProjectAccessToken(
		accessToken: string,
		projectId: number,
		options?: ProjectAccessTokenOptions,
	): Promise<{ token: string; expiresAt: Date | null }> {
		const name = `pmp-auto-${Date.now()}`;
		const scopesFromEnv = (process.env.GITLAB_PROJECT_TOKEN_SCOPES ?? 'api')
			.split(',')
			.map((scope) => scope.trim())
			.filter(Boolean);
		const scopesFromRequest = (options?.scopes ?? [])
			.map((scope) => scope.trim())
			.filter(Boolean);
		const scopes = scopesFromRequest.length > 0 ? scopesFromRequest : scopesFromEnv;

		const accessLevel = Number(options?.access_level ?? process.env.GITLAB_PROJECT_TOKEN_ACCESS_LEVEL ?? 40);
		const expiresDaysInput = options?.expires_days;
		const expiresDays =
			expiresDaysInput === null
				? 0
				: Number(expiresDaysInput ?? process.env.GITLAB_PROJECT_TOKEN_EXPIRES_DAYS ?? 90);

		const payload: CreateProjectAccessTokenPayload = {
			name,
			scopes: scopes.length > 0 ? scopes : ['api'],
			access_level: Number.isFinite(accessLevel) ? accessLevel : 40,
		};

		if (Number.isFinite(expiresDays) && expiresDays > 0) {
			const expiresAt = new Date(Date.now() + expiresDays * 24 * 60 * 60 * 1000);
			payload.expires_at = expiresAt.toISOString().slice(0, 10);
		}

		let response;
		try {
			response = await axios.post<CreateProjectAccessTokenResponse>(
				`${this.apiBaseUrl}/projects/${projectId}/access_tokens`,
				payload,
				{
					headers: { Authorization: `Bearer ${accessToken}` },
				},
			);
		} catch (firstError: unknown) {
			const axiosError = firstError as any;
			const isBadRequest = axiosError?.response?.status === 400;
			const hasExpiresAt = Boolean(payload.expires_at);

			if (!isBadRequest || !hasExpiresAt) {
				throw new Error(getAxiosErrorMessage(firstError));
			}

			const retryPayload: CreateProjectAccessTokenPayload = {
				name: payload.name,
				scopes: payload.scopes,
				access_level: payload.access_level,
			};

			try {
				response = await axios.post<CreateProjectAccessTokenResponse>(
					`${this.apiBaseUrl}/projects/${projectId}/access_tokens`,
					retryPayload,
					{
						headers: { Authorization: `Bearer ${accessToken}` },
					},
				);
			} catch (retryError: unknown) {
				throw new Error(getAxiosErrorMessage(retryError));
			}
		}

		if (!response.data?.token) {
			throw new Error('GitLab không trả về Project Access Token. Vui lòng kiểm tra quyền Maintainer và scope api.');
		}

		return {
			token: response.data.token,
			expiresAt: response.data.expires_at ? new Date(response.data.expires_at) : null,
		};
	}
 }
 
 export const gitlabService = new GitlabService();

const roleAccessLevelMap: Record<ProjectRole, number> = {
	[ProjectRole.VIEWER]: 10,
	[ProjectRole.DEVELOPER]: 30,
	[ProjectRole.MENTOR]: 40,
	[ProjectRole.OWNER]: 50,
};

export async function addProjectMember(
	gitlabProjectId: string,
	gitlabUserId: number,
	role: ProjectRole,
) {
	const token = process.env.GITLAB_ACCESS_TOKEN;
	if (!token) {
		throw new Error('GITLAB_ACCESS_TOKEN is not configured');
	}

	const accessLevel = roleAccessLevelMap[role] ?? roleAccessLevelMap[ProjectRole.DEVELOPER];

	try {
		const response = await axios.post(
			`${gitlabApiBaseUrl}/projects/${gitlabProjectId}/members`,
			{
				user_id: gitlabUserId,
				access_level: accessLevel,
			},
			{
				headers: { 'PRIVATE-TOKEN': token },
			},
		);

		return response.data;
	} catch (error: any) {
		console.error('[gitlab] Failed to add project member', {
			gitlabProjectId,
			gitlabUserId,
			accessLevel,
			status: error?.response?.status,
			data: error?.response?.data,
			message: error?.message,
		});
		throw error;
	}
}

async function getConfig(projectId: number): Promise<GitlabConfig> {
	const repo = AppDataSource.getRepository(GitlabConfig);
	const config = await repo.findOneBy({ project_id: projectId });
	if (!config) {
		throw new Error(`Không tìm thấy GitLab config cho project ${projectId}`);
	}

	if (config.token_expires_at && config.token_expires_at.getTime() <= Date.now()) {
		throw new Error(
			`Project Access Token đã hết hạn cho project ${projectId}. Vui lòng cập nhật token mới trong cấu hình GitLab.`,
		);
	}

	return config;
}

function resolveWebhookBaseUrl(): string {
	const configuredBaseUrl =
		process.env.GITLAB_WEBHOOK_BASE_URL ??
		process.env.BACKEND_PUBLIC_URL ??
		process.env.API_PUBLIC_URL ??
		process.env.BACKEND_URL;

	if (configuredBaseUrl && configuredBaseUrl.trim()) {
		return configuredBaseUrl.trim().replace(/\/+$/, '');
	}

	const port = process.env.PORT ?? '3000';
	return `http://localhost:${port}`;
}

export function buildGitlabWebhookUrl(projectId: number): string {
	return `${resolveWebhookBaseUrl()}/api/gitlab/webhook/${projectId}`;
}

export async function getProjectWebhooks(projectId: number) {
	const config = await getConfig(projectId);
	const webhookUrl = buildGitlabWebhookUrl(projectId);

	const { data } = await axios.get<GitlabProjectWebhook[]>(
		`${gitlabApiBaseUrl}/projects/${config.repo_id}/hooks`,
		{ headers: { 'PRIVATE-TOKEN': config.access_token } },
	);

	const normalizeUrl = (value?: string | null) => (value ?? '').trim().replace(/\/+$/, '');
	const matchedWebhook = data.find((hook) => normalizeUrl(hook.url) === normalizeUrl(webhookUrl)) ?? null;
	let savedWebhookId = config.gitlab_webhook_id;
	let savedWebhookUrl = config.gitlab_webhook_url;

	if (
		matchedWebhook &&
		(config.gitlab_webhook_id !== matchedWebhook.id || config.gitlab_webhook_url !== matchedWebhook.url)
	) {
		const repo = AppDataSource.getRepository(GitlabConfig);
		await repo.update(
			{ id: config.id },
			{
				gitlab_webhook_id: matchedWebhook.id,
				gitlab_webhook_url: matchedWebhook.url,
			},
		);
		savedWebhookId = matchedWebhook.id;
		savedWebhookUrl = matchedWebhook.url;
	}

	return {
		project_id: projectId,
		repo_id: config.repo_id,
		expected_webhook_url: webhookUrl,
		saved_webhook_id: savedWebhookId,
		saved_webhook_url: savedWebhookUrl,
		matched_webhook: matchedWebhook,
		webhooks: data,
	};
}

export async function createOrEnsureProjectWebhook(
	projectId: number,
	options?: ProjectWebhookCreateOptions,
) {
	const config = await getConfig(projectId);
	const webhookUrl = buildGitlabWebhookUrl(projectId);
	const webhookSecret = process.env.GITLAB_WEBHOOK_SECRET;

	if (!webhookSecret) {
		throw new Error('GITLAB_WEBHOOK_SECRET is not configured');
	}

	const normalizeUrl = (value?: string | null) => (value ?? '').trim().replace(/\/+$/, '');

	const listResponse = await axios.get<GitlabProjectWebhook[]>(
		`${gitlabApiBaseUrl}/projects/${config.repo_id}/hooks`,
		{ headers: { 'PRIVATE-TOKEN': config.access_token } },
	);
	const existing = listResponse.data.find(
		(hook) => normalizeUrl(hook.url) === normalizeUrl(webhookUrl),
	);

	const repo = AppDataSource.getRepository(GitlabConfig);
	const selectedTriggers = options?.triggers ?? {};
	const effectiveTriggers = Object.keys(allWebhookEventsPayload).reduce<Record<string, boolean>>((acc, key) => {
		const selected = selectedTriggers[key as keyof typeof allWebhookEventsPayload];
		acc[key] = typeof selected === 'boolean' ? selected : allWebhookEventsPayload[key];
		return acc;
	}, {});

	// Ensure at least one trigger is enabled to avoid invalid webhook payload.
	const hasAnyTriggerEnabled = Object.values(effectiveTriggers).some(Boolean);
	if (!hasAnyTriggerEnabled) {
		throw new Error('At least one webhook trigger must be enabled');
	}

	const basePayload = {
		url: webhookUrl,
		token: webhookSecret,
		enable_ssl_verification: webhookUrl.startsWith('https://'),
		...(options?.name?.trim() ? { name: options.name.trim() } : {}),
	};
	const basePayloadWithoutName = {
		url: webhookUrl,
		token: webhookSecret,
		enable_ssl_verification: webhookUrl.startsWith('https://'),
	};

	const createOrUpdateWithFallback = async (webhookId?: number) => {
		const fullPayload: CreateGitlabWebhookPayload = {
			...basePayload,
			...effectiveTriggers,
		};

		try {
			if (webhookId) {
				const { data } = await axios.put<GitlabProjectWebhook>(
					`${gitlabApiBaseUrl}/projects/${config.repo_id}/hooks/${webhookId}`,
					fullPayload,
					{ headers: { 'PRIVATE-TOKEN': config.access_token } },
				);
				return data;
			}

			const { data } = await axios.post<GitlabProjectWebhook>(
				`${gitlabApiBaseUrl}/projects/${config.repo_id}/hooks`,
				fullPayload,
				{ headers: { 'PRIVATE-TOKEN': config.access_token } },
			);
			return data;
		} catch (error: unknown) {
			const axiosError = error as any;
			const status = axiosError?.response?.status;
			if (status !== 400 && status !== 422) {
				throw new Error(getAxiosErrorMessage(error));
			}

			try {
				const compatiblePayloadWithoutName: CreateGitlabWebhookPayload = {
					...basePayloadWithoutName,
					...Object.keys(compatibleWebhookEventsPayload).reduce<Record<string, boolean>>((acc, key) => {
						acc[key] = effectiveTriggers[key] ?? compatibleWebhookEventsPayload[key];
						return acc;
					}, {}),
				};
				if (webhookId) {
					const { data } = await axios.put<GitlabProjectWebhook>(
						`${gitlabApiBaseUrl}/projects/${config.repo_id}/hooks/${webhookId}`,
						compatiblePayloadWithoutName,
						{ headers: { 'PRIVATE-TOKEN': config.access_token } },
					);
					return data;
				}

				const { data } = await axios.post<GitlabProjectWebhook>(
					`${gitlabApiBaseUrl}/projects/${config.repo_id}/hooks`,
					compatiblePayloadWithoutName,
					{ headers: { 'PRIVATE-TOKEN': config.access_token } },
				);
				return data;
			} catch (retryError: unknown) {
				throw new Error(getAxiosErrorMessage(retryError));
			}
		}
	};

	// Ưu tiên update webhook đã lưu trong DB để tránh tạo webhook mới khi URL tunnel thay đổi.
	if (config.gitlab_webhook_id) {
		try {
			const updatedWebhook = await createOrUpdateWithFallback(config.gitlab_webhook_id);
			await repo.update(
				{ id: config.id },
				{
					gitlab_webhook_id: updatedWebhook.id,
					gitlab_webhook_url: updatedWebhook.url,
				},
			);
			return {
				created: false,
				project_id: projectId,
				repo_id: config.repo_id,
				webhook: updatedWebhook,
			};
		} catch (error: unknown) {
			const message = error instanceof Error ? error.message : '';
			const isNotFound = message.includes('GitLab API error (404)');
			if (!isNotFound) {
				throw error;
			}
		}
	}

	if (existing) {
		const updatedWebhook = await createOrUpdateWithFallback(existing.id);
		await repo.update(
			{ id: config.id },
			{
				gitlab_webhook_id: updatedWebhook.id,
				gitlab_webhook_url: updatedWebhook.url,
			},
		);
		return {
			created: false,
			project_id: projectId,
			repo_id: config.repo_id,
			webhook: updatedWebhook,
		};
	}

	const createdWebhook = await createOrUpdateWithFallback();

	await repo.update(
		{ id: config.id },
		{
			gitlab_webhook_id: createdWebhook.id,
			gitlab_webhook_url: createdWebhook.url,
		},
	);

	return {
		created: true,
		project_id: projectId,
		repo_id: config.repo_id,
		webhook: createdWebhook,
	};
}

export async function updateProjectWebhook(
	projectId: number,
	webhookId: number,
	options?: ProjectWebhookUpdateOptions,
) {
	const config = await getConfig(projectId);
	const webhookUrl = buildGitlabWebhookUrl(projectId);
	const webhookSecret = process.env.GITLAB_WEBHOOK_SECRET;

	if (!webhookSecret) {
		throw new Error('GITLAB_WEBHOOK_SECRET is not configured');
	}

	const selectedTriggers = options?.triggers ?? {};
	const effectiveTriggers = Object.keys(allWebhookEventsPayload).reduce<Record<string, boolean>>((acc, key) => {
		const selected = selectedTriggers[key as keyof typeof allWebhookEventsPayload];
		acc[key] = typeof selected === 'boolean' ? selected : allWebhookEventsPayload[key];
		return acc;
	}, {});

	if (!Object.values(effectiveTriggers).some(Boolean)) {
		throw new Error('At least one webhook trigger must be enabled');
	}

	const basePayload = {
		url: webhookUrl,
		token: webhookSecret,
		enable_ssl_verification: webhookUrl.startsWith('https://'),
		...(options?.name?.trim() ? { name: options.name.trim() } : {}),
	};
	const basePayloadWithoutName = {
		url: webhookUrl,
		token: webhookSecret,
		enable_ssl_verification: webhookUrl.startsWith('https://'),
	};

	const fullPayload: CreateGitlabWebhookPayload = {
		...basePayload,
		...effectiveTriggers,
	};

	try {
		const { data } = await axios.put<GitlabProjectWebhook>(
			`${gitlabApiBaseUrl}/projects/${config.repo_id}/hooks/${webhookId}`,
			fullPayload,
			{ headers: { 'PRIVATE-TOKEN': config.access_token } },
		);
		return data;
	} catch (error: unknown) {
		const axiosError = error as any;
		const status = axiosError?.response?.status;
		if (status !== 400 && status !== 422) {
			throw new Error(getAxiosErrorMessage(error));
		}

		const compatiblePayloadWithoutName: CreateGitlabWebhookPayload = {
			...basePayloadWithoutName,
			...Object.keys(compatibleWebhookEventsPayload).reduce<Record<string, boolean>>((acc, key) => {
				acc[key] = effectiveTriggers[key] ?? compatibleWebhookEventsPayload[key];
				return acc;
			}, {}),
		};

		try {
			const { data } = await axios.put<GitlabProjectWebhook>(
				`${gitlabApiBaseUrl}/projects/${config.repo_id}/hooks/${webhookId}`,
				compatiblePayloadWithoutName,
				{ headers: { 'PRIVATE-TOKEN': config.access_token } },
			);
			return data;
		} catch (retryError: unknown) {
			throw new Error(getAxiosErrorMessage(retryError));
		}
	}
}

export async function deleteProjectWebhook(projectId: number, webhookId: number) {
	const config = await getConfig(projectId);
	await axios.delete(
		`${gitlabApiBaseUrl}/projects/${config.repo_id}/hooks/${webhookId}`,
		{ headers: { 'PRIVATE-TOKEN': config.access_token } },
	);

	if (config.gitlab_webhook_id === webhookId) {
		await AppDataSource.getRepository(GitlabConfig).update(
			{ id: config.id },
			{
				gitlab_webhook_id: null,
				gitlab_webhook_url: null,
			},
		);
	}

	return { deleted: true, webhook_id: webhookId };
}

export async function testProjectWebhook(
	projectId: number,
	webhookId: number,
	trigger: string = 'push_events',
) {
	const config = await getConfig(projectId);

	const attempts = [
		`${gitlabApiBaseUrl}/projects/${config.repo_id}/hooks/${webhookId}/test/${trigger}`,
		`${gitlabApiBaseUrl}/projects/${config.repo_id}/hooks/${webhookId}/test`,
	];

	let lastError: unknown;
	for (const url of attempts) {
		try {
			const { data } = await axios.post(
				url,
				{},
				{ headers: { 'PRIVATE-TOKEN': config.access_token } },
			);
			return {
				tested: true,
				webhook_id: webhookId,
				trigger,
				result: data,
			};
		} catch (error: unknown) {
			lastError = error;
		}
	}

	throw new Error(getAxiosErrorMessage(lastError));
}

export async function syncCommits(projectId: number): Promise<number> {
	const config = await getConfig(projectId);
	const { data } = await axios.get(
		`${gitlabApiBaseUrl}/projects/${config.repo_id}/repository/commits`,
		{ headers: { 'PRIVATE-TOKEN': config.access_token }, params: { per_page: 100 } }
	);

	const repo = AppDataSource.getRepository(GitlabCommit);
	let saved = 0;
	for (const item of data) {
		const resolvedAuthorName = item.author_name ?? item.committer_name ?? null;
		const resolvedAuthorEmail = item.author_email ?? item.committer_email ?? null;
		const exists = await repo.findOneBy({ commit_hash: item.id });
		if (exists) {
			await repo.update(
				{ id: exists.id },
				{
					short_hash: item.short_id ?? null,
					title: item.title ?? null,
					author_name: resolvedAuthorName,
					author_email: resolvedAuthorEmail,
					web_url: item.web_url ?? null,
					committed_at: item.committed_date ? new Date(item.committed_date) : exists.committed_at,
				},
			);
			continue;
		}
		await repo.save({
			gitlab_config_id: config.id,
			commit_hash: item.id,
			message: item.message,
			short_hash: item.short_id ?? null,
			title: item.title ?? null,
			author_name: resolvedAuthorName,
			author_email: resolvedAuthorEmail,
			web_url: item.web_url ?? null,
			committed_at: new Date(item.committed_date),
		});
		saved++;
	}
	return saved;
}

export async function getCommitDetails(projectId: number, commitSha: string) {
	const config = await getConfig(projectId);

	const [commitRes, mergeRequestsRes, pipelinesRes] = await Promise.all([
		axios.get(
			`${gitlabApiBaseUrl}/projects/${encodeURIComponent(config.repo_id)}/repository/commits/${encodeURIComponent(commitSha)}`,
			{ headers: { 'PRIVATE-TOKEN': config.access_token }, params: { stats: true } },
		),
		axios
			.get(
				`${gitlabApiBaseUrl}/projects/${encodeURIComponent(config.repo_id)}/repository/commits/${encodeURIComponent(commitSha)}/merge_requests`,
				{ headers: { 'PRIVATE-TOKEN': config.access_token }, params: { per_page: 20 } },
			)
			.catch(() => ({ data: [] })),
		axios
			.get(
				`${gitlabApiBaseUrl}/projects/${encodeURIComponent(config.repo_id)}/pipelines`,
				{ headers: { 'PRIVATE-TOKEN': config.access_token }, params: { sha: commitSha, per_page: 20 } },
			)
			.catch(() => ({ data: [] })),
	]);

	const commit = commitRes.data ?? {};
	const mergeRequests = (mergeRequestsRes.data ?? []).map((mr: any) => ({
		id: mr.id,
		iid: mr.iid,
		title: mr.title,
		state: mr.state,
		web_url: mr.web_url,
	}));

	const pipelines = (pipelinesRes.data ?? []).map((pipeline: any) => ({
		id: pipeline.id,
		status: pipeline.status,
		ref: pipeline.ref,
		web_url: pipeline.web_url,
		updated_at: pipeline.updated_at,
	}));

	return {
		id: commit.id,
		short_id: commit.short_id,
		title: commit.title,
		message: commit.message,
		author_name: commit.author_name,
		author_email: commit.author_email,
		committed_date: commit.committed_date,
		created_at: commit.created_at,
		web_url: commit.web_url,
		stats: commit.stats ?? null,
		parent_ids: commit.parent_ids ?? [],
		last_pipeline: commit.last_pipeline ?? null,
		merge_requests: mergeRequests,
		pipelines,
		diff: Array.isArray(commit.diff)
			? commit.diff.map((entry: any) => ({
				old_path: entry.old_path,
				new_path: entry.new_path,
				new_file: Boolean(entry.new_file),
				rename_file: Boolean(entry.renamed_file),
				deleted_file: Boolean(entry.deleted_file),
				diff: typeof entry.diff === 'string' ? entry.diff : '',
			}))
			: [],
	};
}

export async function syncMergeRequests(projectId: number): Promise<number> {
	const config = await getConfig(projectId);
	const { data } = await axios.get(
		`${gitlabApiBaseUrl}/projects/${config.repo_id}/merge_requests`,
		{
			headers: { 'PRIVATE-TOKEN': config.access_token },
			params: { state: 'all', per_page: 100 },
		}
	);

	const repo = AppDataSource.getRepository(GitlabMergeRequest);

	// Keep MR data as a fresh snapshot to avoid duplicate growth across repeated sync/webhook calls.
	await repo.delete({ gitlab_config_id: config.id });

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
		{
			headers: { 'PRIVATE-TOKEN': config.access_token },
			params: { per_page: 100 },
		}
	);

	const repo = AppDataSource.getRepository(GitlabPipeline);
	const failedPipelines: Array<{ pipelineId: string; webUrl: string | null; ref: string | null }> = [];

	// Keep pipeline data as a fresh snapshot to avoid duplicate growth across repeated sync/webhook calls.
	await repo.delete({ gitlab_config_id: config.id });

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
		if (statusMap[item.status] === PipelineStatus.FAILED) {
			failedPipelines.push({
				pipelineId: String(item.id),
				webUrl: item.web_url ?? null,
				ref: item.ref ?? null,
			});
		}
		await repo.save({
			gitlab_config_id: config.id,
			gitlab_pipeline_id: String(item.id),
			ref: item.ref ?? null,
			sha: item.sha ?? null,
			web_url: item.web_url ?? null,
			status: statusMap[item.status],
			coverage: item.coverage ? parseFloat(item.coverage) : null,
			duration_seconds: item.duration ?? null,
			ran_at: item.updated_at ? new Date(item.updated_at) : new Date(),
		});
		saved++;
	}

	await notifyPipelineFailedToProjectLeads(config.project_id, failedPipelines);

	return saved;
}

async function notifyPipelineFailedToProjectLeads(
	projectId: number,
	failedPipelines: Array<{ pipelineId: string; webUrl: string | null; ref: string | null }>,
): Promise<void> {
	if (failedPipelines.length === 0) {
		return;
	}

	const projectMemberRepo = AppDataSource.getRepository(ProjectMember);
	const notificationRepo = AppDataSource.getRepository(Notification);

	const leads = await projectMemberRepo.findBy({ projectId });
	const leadUserIds = Array.from(
		new Set(
			leads
				.filter((member) => member.role === ProjectRole.OWNER || member.role === ProjectRole.MENTOR)
				.map((member) => member.userId),
		),
	);

	if (leadUserIds.length === 0) {
		return;
	}

	const refIds = failedPipelines.map((pipeline) => `pipeline:${pipeline.pipelineId}`);
	const existing = await notificationRepo
		.createQueryBuilder('n')
		.select(['n.user_id', 'n.ref_id'])
		.where('n.type = :type', { type: NotificationType.BUILD_FAILED })
		.andWhere('n.user_id IN (:...userIds)', { userIds: leadUserIds })
		.andWhere('n.ref_id IN (:...refIds)', { refIds })
		.getMany();

	const existingKeys = new Set(existing.map((item) => `${item.user_id}:${item.ref_id}`));

	for (const pipeline of failedPipelines) {
		const refId = `pipeline:${pipeline.pipelineId}`;
		for (const userId of leadUserIds) {
			const key = `${userId}:${refId}`;
			if (existingKeys.has(key)) {
				continue;
			}

			const title = 'Pipeline bị thất bại';
			const content = pipeline.webUrl
				? `Pipeline #${pipeline.pipelineId}${pipeline.ref ? ` (${pipeline.ref})` : ''} đã FAILED. Xem chi tiết: ${pipeline.webUrl}`
				: `Pipeline #${pipeline.pipelineId}${pipeline.ref ? ` (${pipeline.ref})` : ''} đã FAILED.`;

			try {
				await notificationService.sendAndSaveByUserId({
					userId,
					type: NotificationType.BUILD_FAILED,
					title,
					content,
					refId,
					refTable: NotificationRefTable.MERGE_REQUEST,
				});
				existingKeys.add(key);
			} catch (error) {
				console.error('Failed to send pipeline failed notification:', error);
			}
		}
	}
}

export async function syncAll(projectId: number) {
	const [commits, mrs, pipelines, vulnerabilities] = await Promise.all([
		syncCommits(projectId),
		syncMergeRequests(projectId),
		syncPipelines(projectId),
		syncVulnerabilities(projectId).catch(() => 0),
	]);

	const repo = AppDataSource.getRepository(GitlabConfig);
	await repo.update({ project_id: projectId }, { last_synced_at: new Date() });
	return { commits, mrs, pipelines, vulnerabilities };
}

export async function syncProjectEvents(
  projectId: number,
  options?: { perPage?: number; page?: number }
): Promise<number> {
  const config = await getConfig(projectId);
  const perPage = options?.perPage && options.perPage > 0 ? options.perPage : 100;
  const page = options?.page && options.page > 0 ? options.page : 1;

  const { data } = await axios.get(
    `${gitlabApiBaseUrl}/projects/${config.repo_id}/events`,
    {
      headers: { "PRIVATE-TOKEN": config.access_token },
      params: { per_page: perPage, page },
    }
  );

  const repo = AppDataSource.getRepository(ProjectActivity);
  const userProviderRepo = AppDataSource.getRepository(UserProvider);
  const gitlabUserIdToUserIdCache = new Map<string, number | null>();
  let saved = 0;

  const resolveLocalUserId = async (gitlabAuthorId: string | null): Promise<number | null> => {
    if (!gitlabAuthorId) {
      return null;
    }
    if (gitlabUserIdToUserIdCache.has(gitlabAuthorId)) {
      return gitlabUserIdToUserIdCache.get(gitlabAuthorId) ?? null;
    }

    const provider = await userProviderRepo.findOne({
      where: {
        provider: AuthProvider.GITLAB,
        provider_id: gitlabAuthorId,
      },
      select: ['user_id'],
    });

    const userId = provider?.user_id ?? null;
    gitlabUserIdToUserIdCache.set(gitlabAuthorId, userId);
    return userId;
  };

  for (const item of data ?? []) {
    // GitLab returns numeric id; store as string to avoid JS bigint issues
    const gitlabEventId = String(item.id);
    const gitlabAuthorId = item.author?.id != null ? String(item.author.id) : null;
    const mappedUserId = await resolveLocalUserId(gitlabAuthorId);
    const exists = await repo.findOne({
      where: { project_id: projectId, source: "GITLAB" as any, gitlab_event_id: gitlabEventId as any },
    });
    if (exists) {
      // Backfill local user mapping for existing rows if available.
      if (!exists.user_id && mappedUserId) {
        exists.user_id = mappedUserId;
        await repo.save(exists);
      }
      continue;
    }

    await repo.save(
      repo.create({
        project_id: projectId,
        user_id: mappedUserId,
        source: "GITLAB",
        gitlab_event_id: gitlabEventId,
        gitlab_action_name: item.action_name ?? null,
        gitlab_target_type: item.target_type ?? null,
        gitlab_target_id: item.target_id != null ? String(item.target_id) : null,
        gitlab_author_id: gitlabAuthorId,
        gitlab_created_at: item.created_at ? new Date(item.created_at) : null,
        gitlab_payload: item,
        // map into existing activity columns for UI compatibility
        type: "GITLAB_EVENT",
        entity_type: item.target_type ?? "GITLAB",
        entity_id: item.target_id != null ? String(item.target_id) : gitlabEventId,
        description: item.action_name ?? null,
      })
    );
    saved++;
  }

  return saved;
}

export async function getProjectEvents(projectId: number) {
  // ensure configured
  await getConfig(projectId);
  return AppDataSource.getRepository(ProjectActivity).find({
    where: { project_id: projectId, source: "GITLAB" as any },
    order: { gitlab_created_at: "DESC" as any, created_at: "DESC" },
  });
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

export async function getPipelineJobs(projectId: number, pipelineId: number) {
	const config = await getConfig(projectId);
	const { data } = await axios.get(
		`${gitlabApiBaseUrl}/projects/${encodeURIComponent(config.repo_id)}/pipelines/${pipelineId}/jobs`,
		{
			headers: { 'PRIVATE-TOKEN': config.access_token },
			params: { per_page: 100, include_retried: true },
		},
	);

	return (data ?? []).map((job: any) => ({
		id: job.id,
		name: job.name,
		stage: job.stage,
		status: job.status,
		duration: job.duration ?? null,
		started_at: job.started_at ?? null,
		finished_at: job.finished_at ?? null,
		web_url: job.web_url ?? null,
		allow_failure: Boolean(job.allow_failure),
	}));
}

async function fetchSastReportArtifact(
	config: GitlabConfig,
	options?: { refs?: string[]; jobName?: string; artifactPath?: string },
) {
	const refs = options?.refs ?? ['main', 'master'];
	const jobName = options?.jobName ?? 'semgrep_scan';
	const artifactPath = options?.artifactPath ?? 'backend/gl-sast-report.json';

	for (const ref of refs) {
		try {
			const encodedArtifactPath = artifactPath
				.split('/')
				.map((segment) => encodeURIComponent(segment))
				.join('/');
			const url =
				`${gitlabApiBaseUrl}/projects/${encodeURIComponent(config.repo_id)}/jobs/artifacts/` +
				`${encodeURIComponent(ref)}/raw/${encodedArtifactPath}`;

			const response = await axios.get(url, {
				headers: { 'PRIVATE-TOKEN': config.access_token },
				params: { job: jobName },
				responseType: 'text',
			});

			const parsed =
				typeof response.data === 'string'
					? JSON.parse(response.data)
					: response.data;

			return {
				report: parsed,
				meta: {
					ref,
					jobName,
					artifactPath,
				},
			};
		} catch (error) {
			if (axios.isAxiosError(error)) {
				const status = error.response?.status;
				if (status === 404 || status === 403) {
					continue;
				}
			}
			throw error;
		}
	}

	return null;
}

export async function syncVulnerabilities(projectId: number): Promise<number> {
	// đầu tiên lấy config để biết repo_id và access_token
	const config = await getConfig(projectId);
	try {
		//gọi gitlab API để lấy danh sách findings
		const { data } = await axios.get(
			`${gitlabApiBaseUrl}/projects/${config.repo_id}/vulnerability_findings`,
			{ headers: { 'PRIVATE-TOKEN': config.access_token },
				params: { per_page:100}//tối đa có 100 findings mỗi lần 
			}
		);
		// tiếp theo thì lấy repo để lưu vào DB
		const repo = AppDataSource.getRepository(Vulnerability);
		let saved = 0;
		//duyệt qua từng finding
		for (const item of data) {
			const normalizedTitle = String(item.title || item.message || '').trim();
			const locationFile =
				item.location?.file ||
				item.location?.blob_path ||
				item.file ||
				null;
			const locationStartLine =
				item.location?.start_line ||
				item.location?.line ||
				null;
			const locationEndLine =
				item.location?.end_line ||
				locationStartLine ||
				null;

			// Ưu tiên fingerprint chuẩn từ GitLab, fallback theo location để giữ trace file/line.
			const fingerprint =
				item.fingerprint ||
				item.uuid ||
				(locationFile ? `${locationFile}:${locationStartLine ?? 'na'}:${item.id || item.title}` : null) ||
				`${config.id}_${item.id || item.title}`;
			const externalFindingId = item.id || item.uuid ? String(item.id || item.uuid) : null;
			//map severity từ gitlab sang enum 
			//gitlab sẽ trả về severity là critical, high, medium, low
			// DB cần: CRITICAL, HIGH, MEDIUM, LOW
			const severity = mapSeverity(item.severity);
			//map scanner type
			const scanner = mapScanner(item.scanner?.name) ?? VulnerabilityScanner.SAST;
			//lấy CVE nếu có
			const cve = item.identifiers?.find((i: any) => i.type === 'cve')?.value || null;
			const referenceUrl =
				item.identifiers?.find((i: any) => typeof i?.url === 'string')?.url ||
				item.links?.[0]?.url ||
				null;
			const issueDescription =
				item.description ||
				(item.message ? String(item.message) : null) ||
				(locationFile
					? `File: ${locationFile}${locationStartLine ? `, line: ${locationStartLine}` : ''}`
					: null);
			// sau rồi check fingerprint đã có trong DB chưa
			const dedupeWhere: any[] = [];
			if (fingerprint) {
				dedupeWhere.push({ gitlab_config_id: config.id, fingerprint });
			}
			if (externalFindingId) {
				dedupeWhere.push({ gitlab_config_id: config.id, external_finding_id: externalFindingId });
			}
			if (normalizedTitle && locationFile) {
				dedupeWhere.push({
					gitlab_config_id: config.id,
					title: normalizedTitle,
					location_file: locationFile,
					location_start_line: locationStartLine,
				});
			}

			const exists = await repo.findOne({
				where: dedupeWhere.length > 0 ? dedupeWhere : { gitlab_config_id: config.id, fingerprint },
			});
			if (exists) {
				// đã có rồi thì update
				exists.title = item.title;
				exists.description = issueDescription;
				exists.severity = severity;
				exists.scanner = scanner;
				exists.cve = cve;
				exists.location_file = locationFile;
				exists.location_start_line = locationStartLine;
				exists.location_end_line = locationEndLine;
				exists.reference_url = referenceUrl;
				exists.external_finding_id = externalFindingId || exists.external_finding_id;
				await repo.save(exists);
			} else {
				// chưa có thì tạo mới
				await repo.save({
					gitlab_config_id: config.id,
					fingerprint: fingerprint,
					external_finding_id: externalFindingId,
					title: item.title,
					description: issueDescription,
					severity: severity,
					scanner: scanner,
					cve: cve,
					location_file: locationFile,
					location_start_line: locationStartLine,
					location_end_line: locationEndLine,
					reference_url: referenceUrl,
					status: VulnerabilityStatus.OPEN,
				});
				saved++;
			}
		}
		return saved;
	} catch (error: any) {
		if (axios.isAxiosError(error)) {
			const status = error.response?.status ?? 500;

			if (status === 401 || status === 403 || status === 404) {
				try {
					const artifact = await fetchSastReportArtifact(config, {
						refs: ['main', 'master'],
						jobName: 'semgrep_scan',
						artifactPath: 'backend/gl-sast-report.json',
					});

					if (artifact?.report) {
						const savedFromArtifact = await syncVulnerabilitiesFromReport(projectId, artifact.report);
						console.log('[gitlab] syncVulnerabilities fallback via artifact success', {
							projectId,
							repoId: config.repo_id,
							saved: savedFromArtifact,
							ref: artifact.meta.ref,
							job: artifact.meta.jobName,
							artifactPath: artifact.meta.artifactPath,
						});
						return savedFromArtifact;
					}
				} catch (artifactError) {
					console.error('[gitlab] fallback artifact sync failed', {
						projectId,
						repoId: config.repo_id,
						error: artifactError instanceof Error ? artifactError.message : String(artifactError),
					});
				}
			}

			console.error('[gitlab] syncVulnerabilities failed', {
				projectId,
				repoId: config.repo_id,
				status,
				url: `${gitlabApiBaseUrl}/projects/${config.repo_id}/vulnerability_findings`,
				response: error.response?.data,
			});

			if (status === 401) {
				throw new GitlabSyncError(
					'GitLab token không hợp lệ hoặc đã hết hạn. Vui lòng cập nhật lại Access Token.',
					401,
					'GITLAB_TOKEN_INVALID',
				);
			}

			if (status === 403) {
				throw new GitlabSyncError(
					'GitLab từ chối truy cập Security findings (403). Token cần scope api/read_api và tài khoản phải có quyền Security của project.',
					403,
					'GITLAB_SECURITY_FORBIDDEN',
				);
			}

			if (status === 404) {
				throw new GitlabSyncError(
					'Không tìm thấy project/repository trên GitLab hoặc endpoint Security không khả dụng cho project này.',
					404,
					'GITLAB_PROJECT_NOT_FOUND',
				);
			}

			throw new GitlabSyncError(getAxiosErrorMessage(error), status, 'GITLAB_API_ERROR');
		}

		throw new GitlabSyncError(
			`Lỗi khi đồng bộ vulnerabilities: ${error?.message ?? 'Unknown error'}`,
			500,
			'GITLAB_SYNC_UNKNOWN',
		);
	}
}
// Hàm helper: Map severity từ GitLab sang enum
function mapSeverity(gitlabSeverity: string): VulnerabilitySeverity {
  const map: Record<string, VulnerabilitySeverity> = {
    'critical': VulnerabilitySeverity.CRITICAL,
    'high': VulnerabilitySeverity.HIGH,
    'medium': VulnerabilitySeverity.MEDIUM,
    'low': VulnerabilitySeverity.LOW,
    'info': VulnerabilitySeverity.LOW,
  };
  return map[gitlabSeverity.toLowerCase()] || VulnerabilitySeverity.MEDIUM;
}

// Hàm helper: Map scanner name sang enum
function mapScanner(scannerName: string): VulnerabilityScanner | null {
  if (!scannerName) return null;
  
  const name = scannerName.toLowerCase();
  if (name.includes('sast')) return VulnerabilityScanner.SAST;
  if (name.includes('dependency')) return VulnerabilityScanner.DEPENDENCY;
  if (name.includes('container')) return VulnerabilityScanner.CONTAINER;
  if (name.includes('secret')) return VulnerabilityScanner.SECRET;
  
  return null;
}

// Parse SAST report từ gl-sast-report.json file
export async function syncVulnerabilitiesFromReport(projectId: number, reportContent: any): Promise<number> {
	const config = await getConfig(projectId);
	
	try {
		// Parse SAST report format
		const report = typeof reportContent === 'string' ? JSON.parse(reportContent) : reportContent;
		const vulnerabilities = report.vulnerabilities || [];

		const normalizeString = (value: unknown): string | null => {
			if (typeof value !== 'string') return null;
			const normalized = value.trim();
			if (!normalized || normalized === 'undefined' || normalized === 'null') return null;
			return normalized;
		};

		const normalizeLine = (value: unknown): number | null => {
			if (typeof value === 'number' && Number.isFinite(value)) return value;
			if (typeof value === 'string') {
				const parsed = Number(value);
				return Number.isFinite(parsed) ? parsed : null;
			}
			return null;
		};
		
		const repo = AppDataSource.getRepository(Vulnerability);
		let saved = 0;
		
		for (const item of vulnerabilities) {
			const externalFindingId =
				typeof item.id === 'string' || typeof item.id === 'number'
					? String(item.id)
					: typeof item.uuid === 'string' || typeof item.uuid === 'number'
						? String(item.uuid)
						: null;
			const locationFile =
				normalizeString(item.location?.file) ||
				normalizeString(item.location?.blob_path) ||
				normalizeString(item.file);
			const locationStartLine =
				normalizeLine(item.location?.start_line) ||
				normalizeLine(item.location?.line) ||
				normalizeLine(item.start_line);
			const locationEndLine = normalizeLine(item.location?.end_line) || normalizeLine(item.end_line) || locationStartLine;
			const ruleId = normalizeString(item.id) || normalizeString(item?.identifiers?.[0]?.value) || 'unknown';
			const fingerprint =
				normalizeString(item.fingerprint) ||
				(locationFile ? `${locationFile}:${locationStartLine ?? 'na'}:${ruleId}` : `${config.id}:${ruleId}`);
			
			// Map severity
			const severity = mapSeverity(item.severity || 'medium');
			
			// Map scanner type (Semgrep = SAST)
			const scanner = item.scanner?.name ? mapScanner(item.scanner.name) : VulnerabilityScanner.SAST;
			
			// Lấy CWE/CVE nếu có
			const cve =
				normalizeString(item.identifiers?.find((i: any) => i.type === 'cve')?.value) ||
				(normalizeString(item.cve)?.split('/')[0] ?? null) ||
				(normalizeString(item.cwe)?.split('/')[0] ?? null);
			const referenceUrl =
				normalizeString(item.identifiers?.find((i: any) => typeof i?.url === 'string')?.url) ||
				normalizeString(item.links?.[0]?.url) ||
				normalizeString(item.url);
			const issueDescription =
				normalizeString(item.description) ||
				normalizeString(item.message) ||
				(locationFile
					? `File: ${locationFile}${locationStartLine ? `, line: ${locationStartLine}` : ''}`
					: 'SAST finding');
			
			// Check fingerprint đã tồn tại hay chưa
			const exists = await repo.findOne({
				where: externalFindingId
					? [
							{ gitlab_config_id: config.id, fingerprint: fingerprint },
							{ gitlab_config_id: config.id, external_finding_id: externalFindingId },
						]
					: { gitlab_config_id: config.id, fingerprint: fingerprint },
			});
			
			if (exists) {
				// Update existing
				exists.title = normalizeString(item.title) || normalizeString(item.message) || 'SAST Finding';
				exists.description = issueDescription;
				exists.severity = severity;
				exists.scanner = scanner;
				exists.cve = cve;
				exists.location_file = locationFile;
				exists.location_start_line = locationStartLine;
				exists.location_end_line = locationEndLine;
				exists.reference_url = referenceUrl;
				exists.external_finding_id = externalFindingId || exists.external_finding_id;
				await repo.save(exists);
			} else {
				// Create new
				await repo.save({
					gitlab_config_id: config.id,
					fingerprint: fingerprint,
					external_finding_id: externalFindingId,
					title: normalizeString(item.title) || normalizeString(item.message) || 'SAST Finding',
					description: issueDescription,
					severity: severity,
					scanner: scanner,
					cve: cve,
					location_file: locationFile,
					location_start_line: locationStartLine,
					location_end_line: locationEndLine,
					reference_url: referenceUrl,
					status: VulnerabilityStatus.OPEN,
				});
				saved++;
			}
		}
		
		console.log(`Synced ${saved} new vulnerabilities from SAST report for project ${projectId}`);
		return saved;
	} catch (error: any) {
		console.error('Error syncing vulnerabilities from report:', error);
		throw new Error(`Lỗi parse SAST report: ${error.message}`);
	}
}