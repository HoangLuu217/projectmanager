 import axios from 'axios';
import { AppDataSource } from '../config/database';
import { IsNull, MoreThanOrEqual, Not } from 'typeorm';
import { GitlabCommit } from '../models/gitlab-commit.model';
import { GitlabConfig } from '../models/gitlab-config.model';
import { GitlabMergeRequest, MergeRequestStatus } from '../models/gitlab-merge-request.model';
import { GitlabPipeline, PipelineStatus } from '../models/gitlab-pipeline.model';
import { Project } from '../models/project.model';
import { ProjectRole } from '../models/project-member.model';
import { ProjectActivity } from '../models/project-activity.model';
import { AuthProvider, UserProvider } from '../models/user-provider.model';
import { User } from '../models/user.model';
import { Vulnerability,VulnerabilityScanner,VulnerabilitySeverity, VulnerabilityStatus } from '../models/vulnerability.model';
import { NotificationType, NotificationRefTable } from '../models/notification.model';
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

type GitlabRepositorySummary = {
	id: number;
	name: string;
	path_with_namespace: string;
	web_url: string;
	visibility?: string;
	default_branch?: string | null;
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
			throw new Error('GitLab did not return a Project Access Token. Please check Maintainer permissions and api scope.');
		}

		return {
			token: response.data.token,
			expiresAt: response.data.expires_at ? new Date(response.data.expires_at) : null,
		};
	}

	async listUserProjects(accessToken: string): Promise<GitlabRepositorySummary[]> {
		try {
			const response = await axios.get<GitlabRepositorySummary[]>(
				`${this.apiBaseUrl}/projects?membership=true&simple=true&order_by=last_activity_at&sort=desc&per_page=100`,
				{
					headers: { Authorization: `Bearer ${accessToken}` },
				},
			);

			return response.data;
		} catch (error: unknown) {
			throw new Error(getAxiosErrorMessage(error));
		}
	}

	async getProjectById(accessToken: string, projectId: number): Promise<GitlabRepositorySummary> {
		try {
			const response = await axios.get<GitlabRepositorySummary>(
				`${this.apiBaseUrl}/projects/${projectId}`,
				{
					headers: { Authorization: `Bearer ${accessToken}` },
				},
			);

			return response.data;
		} catch (error: unknown) {
			throw new Error(getAxiosErrorMessage(error));
		}
	}
 }
 
 export const gitlabService = new GitlabService();

async function resolveGitlabUser(options: { gitlabUserId?: number | null; email?: string | null }): Promise<User | null> {
	const providerRepo = AppDataSource.getRepository(UserProvider);
	const userRepo = AppDataSource.getRepository(User);

	if (options.gitlabUserId !== undefined && options.gitlabUserId !== null) {
		const provider = await providerRepo.findOne({
			where: {
				provider: AuthProvider.GITLAB,
				provider_id: String(options.gitlabUserId),
			},
			relations: ['user'],
		});

		if (provider?.user) {
			return provider.user;
		}
	}

	if (options.email && options.email.trim()) {
		const normalizedEmail = options.email.trim().toLowerCase();
		const provider = await providerRepo.findOne({
			where: {
				provider: AuthProvider.GITLAB,
				provider_email: normalizedEmail,
			},
			relations: ['user'],
		});

		if (provider?.user) {
			return provider.user;
		}

		const user = await userRepo.findOne({ where: { email: normalizedEmail } });
		if (user) {
			return user;
		}
	}

	return null;
}

async function resolvePipelineStatus(configId: number, sha?: string | null): Promise<PipelineStatus | null> {
	if (!sha) {
		return null;
	}

	const pipeline = await AppDataSource.getRepository(GitlabPipeline).findOne({
		where: { gitlab_config_id: configId, sha },
		order: { ran_at: 'DESC' },
	});

	return pipeline?.status ?? null;
}

async function markGitlabSynced(configId: number): Promise<void> {
	await AppDataSource.getRepository(GitlabConfig).update({ id: configId }, { last_synced_at: new Date() });
}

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
		throw new Error(`GitLab config not found for project ${projectId}`);
	}

	if (config.token_expires_at && config.token_expires_at.getTime() <= Date.now()) {
		throw new Error(
			`Project Access Token has expired for project ${projectId}. Please update the new token in GitLab configuration.`,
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

	// Prioritize updating saved webhook in DB to avoid creating new webhook when tunnel URL changes.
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

export async function syncCommits(projectId: number, options?: { maxPages?: number }): Promise<number> {
	const config = await getConfig(projectId);
	let data: any[] = [];
	let page = 1;
	const perPage = 100;
	const maxPages = options?.maxPages ?? 20;
	while (page <= maxPages) {
		const response = await axios.get(
			`${gitlabApiBaseUrl}/projects/${config.repo_id}/repository/commits`,
			{
				headers: { 'PRIVATE-TOKEN': config.access_token },
				params: { per_page: perPage, page, all: true }
			}
		);
		if (response.data && Array.isArray(response.data)) {
			data = data.concat(response.data);
		}
		if (!response.data || !Array.isArray(response.data) || response.data.length < perPage) {
			break;
		}
		page++;
	}

	const repo = AppDataSource.getRepository(GitlabCommit);
	let saved = 0;
	
	const existingCommits = await repo.find({ where: { gitlab_config_id: config.id } });
	const existingDocsMap = new Map(existingCommits.map(c => [c.commit_hash, c]));
	const commitsToSave: GitlabCommit[] = [];

	for (const item of data) {
		const existing = existingDocsMap.get(item.id);

		if (existing) {
			if (item.message !== undefined) existing.message = item.message;
			if (item.short_id !== undefined) existing.short_hash = item.short_id;
			if (item.title !== undefined) existing.title = item.title;
			if (item.author_name !== undefined) existing.author_name = item.author_name;
			if (item.author_email !== undefined) existing.author_email = item.author_email;
			if (item.web_url !== undefined) existing.web_url = item.web_url;
			commitsToSave.push(existing);
			continue;
		}

		// Resolve user only for new commits to save time!
		const resolvedUser = await resolveGitlabUser({ email: item.author_email ?? null });
		
		const newCommit = repo.create({
			gitlab_config_id: config.id,
			commit_hash: item.id,
			message: item.message,
			short_hash: item.short_id ?? null,
			title: item.title ?? null,
			author_name: item.author_name ?? null,
			author_email: item.author_email ?? null,
			web_url: item.web_url ?? null,
			author_id: resolvedUser?.id ?? null,
			committed_at: new Date(item.committed_date),
		});
		commitsToSave.push(newCommit);
		saved++;
	}

	if (commitsToSave.length > 0) {
		for (let i = 0; i < commitsToSave.length; i += 100) {
			await repo.save(commitsToSave.slice(i, i + 100));
		}
	}

	await markGitlabSynced(config.id);
	return saved;
}

export async function syncMergeRequests(projectId: number, options?: { maxPages?: number }): Promise<number> {
	const config = await getConfig(projectId);
	let data: any[] = [];
	let page = 1;
	const perPage = 100;
	const maxPages = options?.maxPages ?? 20;
	while (page <= maxPages) {
		const response = await axios.get(
			`${gitlabApiBaseUrl}/projects/${config.repo_id}/merge_requests`,
			{
				headers: { 'PRIVATE-TOKEN': config.access_token },
				params: { per_page: perPage, page }
			}
		);
		if (response.data && Array.isArray(response.data)) {
			data = data.concat(response.data);
		}
		if (!response.data || !Array.isArray(response.data) || response.data.length < perPage) {
			break;
		}
		page++;
	}

	const repo = AppDataSource.getRepository(GitlabMergeRequest);
	let saved = 0;
	const statusMap: Record<string, MergeRequestStatus> = {
		opened: MergeRequestStatus.OPEN,
		merged: MergeRequestStatus.MERGED,
		closed: MergeRequestStatus.CLOSED,
	};
	
	const existingMRs = await repo.find({ where: { gitlab_config_id: config.id } });
	const existingMap = new Map(existingMRs.map(mr => [mr.gitlab_mr_iid, mr]));
	const mrsToSave: GitlabMergeRequest[] = [];

	for (const item of data) {
		const mrSha = item.sha ?? item.merge_commit_sha ?? item.diff_refs?.head_sha ?? item.head_pipeline?.sha ?? null;
		const commentCount = Number.isFinite(Number(item.user_notes_count)) ? Number(item.user_notes_count) : 0;
		const existing = existingMap.get(item.iid);

		if (existing) {
			const pipelineStatus = mrSha ? await resolvePipelineStatus(config.id, mrSha) : null;
			existing.title = item.title;
			if (item.author?.name !== undefined) existing.author_name = item.author?.name;
			if (item.author?.username !== undefined) existing.author_username = item.author?.username;
			if (item.author?.avatar_url !== undefined) existing.author_avatar_url = item.author?.avatar_url;
			existing.comment_count = commentCount;
			existing.pipeline_status = pipelineStatus;
			existing.status = statusMap[item.state] ?? MergeRequestStatus.OPEN;
			existing.merged_at = item.merged_at ? new Date(item.merged_at) : null;
			mrsToSave.push(existing);
			continue;
		}

		// Only resolve user for new MRs
		const resolvedUser = await resolveGitlabUser({
			gitlabUserId: item.author?.id ?? null,
			email: item.author?.email ?? null,
		});
		const pipelineStatus = mrSha ? await resolvePipelineStatus(config.id, mrSha) : null;

		const newMR = repo.create({
			gitlab_config_id: config.id,
			gitlab_mr_iid: item.iid,
			title: item.title,
			author_id: resolvedUser?.id ?? null,
			author_name: item.author?.name ?? null,
			author_username: item.author?.username ?? null,
			author_avatar_url: item.author?.avatar_url ?? resolvedUser?.avatar_url ?? null,
			comment_count: commentCount,
			pipeline_status: pipelineStatus,
			status: statusMap[item.state] ?? MergeRequestStatus.OPEN,
			merged_at: item.merged_at ? new Date(item.merged_at) : null,
		});
		mrsToSave.push(newMR);
		saved++;
	}

	if (mrsToSave.length > 0) {
		for (let i = 0; i < mrsToSave.length; i += 100) {
			await repo.save(mrsToSave.slice(i, i + 100));
		}
	}
	await markGitlabSynced(config.id);
	return saved;
}

export async function syncPipelines(projectId: number, options?: { maxPages?: number }): Promise<number> {
	const config = await getConfig(projectId);
	let data: any[] = [];
	let page = 1;
	const perPage = 100;
	const maxPages = options?.maxPages ?? 20;
	while (page <= maxPages) {
		const response = await axios.get(
			`${gitlabApiBaseUrl}/projects/${config.repo_id}/pipelines`,
			{
				headers: { 'PRIVATE-TOKEN': config.access_token },
				params: { per_page: perPage, page }
			}
		);
		if (response.data && Array.isArray(response.data)) {
			data = data.concat(response.data);
		}
		if (!response.data || !Array.isArray(response.data) || response.data.length < perPage) {
			break;
		}
		page++;
	}

	const repo = AppDataSource.getRepository(GitlabPipeline);
	let saved = 0;
	const statusMap: Record<string, PipelineStatus> = {
		success: PipelineStatus.SUCCESS,
		failed: PipelineStatus.FAILED,
		running: PipelineStatus.RUNNING,
		pending: PipelineStatus.RUNNING,
		created: PipelineStatus.RUNNING,
		preparing: PipelineStatus.RUNNING,
		waiting_for_resource: PipelineStatus.RUNNING,
		manual: PipelineStatus.RUNNING,
		canceled: PipelineStatus.FAILED,
		skipped: PipelineStatus.SUCCESS,
	};

	const existingPipelines = await repo.find({ where: { gitlab_config_id: config.id } });
	const existingMap = new Map(existingPipelines.filter(p => p.gitlab_pipeline_id).map(p => [p.gitlab_pipeline_id, p]));
	const legacyPipelines = existingPipelines.filter(p => !p.gitlab_pipeline_id);

	const pipelinesToSave: GitlabPipeline[] = [];

	for (const item of data) {
		const status = statusMap[item.status];
		if (!status) {
			continue;
		}

		const pipelineId = String(item.id);
		const existing = existingMap.get(pipelineId);

		if (existing) {
			existing.ref = item.ref ?? null;
			existing.sha = item.sha ?? null;
			existing.web_url = item.web_url ?? null;
			existing.status = status;
			existing.coverage = item.coverage ? parseFloat(item.coverage) : null;
			existing.duration_seconds = item.duration ?? null;
			pipelinesToSave.push(existing);
			continue;
		}

		// Legacy cleanup path
		const legacyRow = legacyPipelines.find(p => p.sha === (item.sha ?? null));
		if (legacyRow) {
			legacyRow.gitlab_pipeline_id = pipelineId;
			legacyRow.ref = item.ref ?? null;
			legacyRow.sha = item.sha ?? null;
			legacyRow.web_url = item.web_url ?? null;
			legacyRow.status = status;
			legacyRow.coverage = item.coverage ? parseFloat(item.coverage) : null;
			legacyRow.duration_seconds = item.duration ?? null;
			pipelinesToSave.push(legacyRow);
			// Remove from legacy array so we don't reuse it
			legacyPipelines.splice(legacyPipelines.indexOf(legacyRow), 1);
			continue;
		}

		const newPipeline = repo.create({
			gitlab_config_id: config.id,
			gitlab_pipeline_id: pipelineId,
			ref: item.ref ?? null,
			sha: item.sha ?? null,
			web_url: item.web_url ?? null,
			status,
			coverage: item.coverage ? parseFloat(item.coverage) : null,
			duration_seconds: item.duration ?? null,
		});
		pipelinesToSave.push(newPipeline);
		saved++;
	}

	if (pipelinesToSave.length > 0) {
		// Save 100 items at a time to prevent large insert issues
		for (let i = 0; i < pipelinesToSave.length; i += 100) {
			await repo.save(pipelinesToSave.slice(i, i + 100));
		}
	}

	await markGitlabSynced(config.id);
	return saved;
}

export async function syncAll(projectId: number) {
	const [commits, mrs, pipelines, events] = await Promise.all([
		syncCommits(projectId),
		syncMergeRequests(projectId),
		syncPipelines(projectId),
		syncProjectEvents(projectId, { perPage: 100, page: 1 }),
	]);

	let vulnerabilities = 0;
	let vulnerabilitiesWarning: string | null = null;
	try {
		vulnerabilities = await syncVulnerabilities(projectId);
	} catch (error: unknown) {
		vulnerabilitiesWarning =
			error instanceof Error ? error.message : 'Failed to sync vulnerabilities';
	}

	const repo = AppDataSource.getRepository(GitlabConfig);
	await repo.update({ project_id: projectId }, { last_synced_at: new Date() });
	return { commits, mrs, pipelines, events, vulnerabilities, vulnerabilitiesWarning };
}

export async function resetAndSyncGitlabData(projectId: number) {
	const config = await getConfig(projectId);
	await AppDataSource.transaction(async (manager) => {
		await manager.delete(GitlabCommit, { gitlab_config_id: config.id });
		await manager.delete(GitlabMergeRequest, { gitlab_config_id: config.id });
		await manager.delete(GitlabPipeline, { gitlab_config_id: config.id });
	});

	return syncAll(projectId);
}

// Backfill missing gitlab_pipeline_id, ref, sha, web_url for old pipelines
export async function backfillPipelineData(projectId: number): Promise<number> {
	const config = await getConfig(projectId);
	const { data } = await axios.get(
		`${gitlabApiBaseUrl}/projects/${config.repo_id}/pipelines?per_page=100`,
		{ headers: { 'PRIVATE-TOKEN': config.access_token } }
	);

	const repo = AppDataSource.getRepository(GitlabPipeline);
	let updated = 0;

	// GitLab Pipeline ID → GitLab data mapping
	const gitlabDataMap = new Map<string, any>(data.map((item: any) => [String(item.id), item]));

	// Find pipelines with NULL gitlab_pipeline_id and try to backfill
	const pipelinesWithoutId = await repo.find({
		where: {
			gitlab_config_id: config.id,
			ran_at: MoreThanOrEqual(new Date(new Date().getTime() - 30 * 24 * 60 * 60 * 1000)),
		},
		order: { ran_at: 'DESC' },
	});

	for (const pipeline of pipelinesWithoutId) {
		// Try to match by status and timestamp (approximate matching)
		for (const [gitlabId, gitlabData] of gitlabDataMap.entries()) {
			const isApproximateMatch = 
				pipeline.status === GITLAB_STATUS_MAP[gitlabData.status] &&
				Math.abs((new Date(gitlabData.created_at).getTime() - pipeline.ran_at.getTime()) / 1000) < 60;
			
			if (isApproximateMatch && !pipeline.gitlab_pipeline_id) {
				pipeline.gitlab_pipeline_id = String(gitlabId);
				pipeline.ref = gitlabData.ref ?? null;
				pipeline.sha = gitlabData.sha ?? null;
				pipeline.web_url = gitlabData.web_url ?? null;
				await repo.save(pipeline);
				updated++;
				break;
			}
		}
	}

	return updated;
}

const GITLAB_STATUS_MAP: Record<string, PipelineStatus> = {
	success: PipelineStatus.SUCCESS,
	failed: PipelineStatus.FAILED,
	running: PipelineStatus.RUNNING,
};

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

    const targetId = item.target_id != null ? String(item.target_id) : null;
    const targetIid = item.target_iid != null ? String(item.target_iid) : null;

    await repo.save(
      repo.create({
        project_id: projectId,
        user_id: mappedUserId,
        source: "GITLAB",
        gitlab_event_id: gitlabEventId,
        gitlab_action_name: item.action_name ?? null,
        gitlab_target_type: item.target_type ?? null,
        gitlab_target_id: targetId,
        gitlab_author_id: gitlabAuthorId,
        gitlab_created_at: item.created_at ? new Date(item.created_at) : null,
        gitlab_payload: item,
        // map into existing activity columns for UI compatibility
        type: "GITLAB_EVENT",
        entity_type: item.target_type ?? "GITLAB",
        entity_id: targetIid ?? targetId ?? gitlabEventId,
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
		relations: ['author'],
		order: { committed_at: 'DESC' },
	});
}

export async function getCommitDetails(projectId: number, sha: string) {
	const config = await getConfig(projectId);
	const headers = { 'PRIVATE-TOKEN': config.access_token };
	const encodedSha = encodeURIComponent(sha);

	const [{ data: commit }, { data: diff }] = await Promise.all([
		axios.get(
			`${gitlabApiBaseUrl}/projects/${config.repo_id}/repository/commits/${encodedSha}`,
			{ headers },
		),
		axios.get(
			`${gitlabApiBaseUrl}/projects/${config.repo_id}/repository/commits/${encodedSha}/diff`,
			{ headers },
		),
	]);

	let mergeRequests: any[] = [];
	try {
		const { data } = await axios.get(
			`${gitlabApiBaseUrl}/projects/${config.repo_id}/repository/commits/${encodedSha}/merge_requests`,
			{ headers },
		);
		mergeRequests = Array.isArray(data) ? data : [];
	} catch {
		mergeRequests = [];
	}

	let pipelines: any[] = [];
	try {
		const { data } = await axios.get(
			`${gitlabApiBaseUrl}/projects/${config.repo_id}/pipelines`,
			{ headers, params: { sha, per_page: 20 } },
		);
		pipelines = Array.isArray(data) ? data : [];
	} catch {
		pipelines = [];
	}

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
		merge_requests: mergeRequests.map((mr: any) => ({
			id: mr.id,
			iid: mr.iid,
			title: mr.title,
			state: mr.state,
			web_url: mr.web_url,
		})),
		pipelines: pipelines.map((pipeline: any) => ({
			id: pipeline.id,
			status: pipeline.status,
			ref: pipeline.ref ?? null,
			web_url: pipeline.web_url ?? null,
			updated_at: pipeline.updated_at ?? null,
		})),
		diff: (Array.isArray(diff) ? diff : []).map((entry: any) => ({
			old_path: entry.old_path,
			new_path: entry.new_path,
			new_file: Boolean(entry.new_file),
			rename_file: Boolean(entry.renamed_file ?? entry.rename_file),
			deleted_file: Boolean(entry.deleted_file),
			diff: entry.diff ?? '',
		})),
	};
}

export async function addMergeRequestComment(
  projectId: number,
  mrIid: string,
  body: string,
  userId: number
) {
  const config = await getConfig(projectId);
  
  const userProviderRepo = AppDataSource.getRepository(UserProvider);
  const provider = await userProviderRepo.findOne({
    where: {
      user_id: userId,
      provider: AuthProvider.GITLAB,
    }
  });

  const headers: Record<string, string> = {};
  if (provider?.access_token) {
    console.log('[DEBUG] Posting comment with User OAuth token for user_id:', userId);
    headers['Authorization'] = `Bearer ${provider.access_token}`;
  } else {
    console.log('[DEBUG] FALLBACK: Posting comment with Project Access Token because no provider token found for user_id:', userId, 'provider:', provider);
    headers['PRIVATE-TOKEN'] = config.access_token;
  }

  const encodedMrIid = encodeURIComponent(mrIid);
  try {
    const { data } = await axios.post(
      `${gitlabApiBaseUrl}/projects/${config.repo_id}/merge_requests/${encodedMrIid}/notes`,
      { body },
      { headers }
    );
    return data;
  } catch (error) {
    if ((error as any).response?.status === 401 && headers['Authorization']) {
      console.log('[DEBUG] Token expired. FALLBACK to Project Access Token for user_id:', userId);
      const fallbackHeaders = { 'PRIVATE-TOKEN': config.access_token };
      const { data } = await axios.post(
        `${gitlabApiBaseUrl}/projects/${config.repo_id}/merge_requests/${encodedMrIid}/notes`,
        { body },
        { headers: fallbackHeaders }
      );
      return data;
    }
    throw new Error(getAxiosErrorMessage(error));
  }
}

export async function updateMergeRequestComment(
  projectId: number,
  mrIid: string,
  noteId: number,
  body: string,
  userId: number
) {
  const config = await getConfig(projectId);

  const userProviderRepo = AppDataSource.getRepository(UserProvider);
  const provider = await userProviderRepo.findOne({
    where: {
      user_id: userId,
      provider: AuthProvider.GITLAB,
    }
  });

  const headers: Record<string, string> = {};
  if (provider?.access_token) {
    headers['Authorization'] = `Bearer ${provider.access_token}`;
  } else {
    headers['PRIVATE-TOKEN'] = config.access_token;
  }

  const encodedMrIid = encodeURIComponent(mrIid);
  try {
    const { data } = await axios.put(
      `${gitlabApiBaseUrl}/projects/${config.repo_id}/merge_requests/${encodedMrIid}/notes/${noteId}`,
      { body },
      { headers }
    );
    return data;
  } catch (error) {
    if ((error as any).response?.status === 401 && headers['Authorization']) {
      console.log('[DEBUG] Token expired. FALLBACK to Project Access Token for user_id:', userId);
      const fallbackHeaders = { 'PRIVATE-TOKEN': config.access_token };
      const { data } = await axios.put(
        `${gitlabApiBaseUrl}/projects/${config.repo_id}/merge_requests/${encodedMrIid}/notes/${noteId}`,
        { body },
        { headers: fallbackHeaders }
      );
      return data;
    }
    throw new Error(getAxiosErrorMessage(error));
  }
}

export async function deleteMergeRequestComment(
  projectId: number,
  mrIid: string,
  noteId: number,
  userId: number
) {
  const config = await getConfig(projectId);

  const userProviderRepo = AppDataSource.getRepository(UserProvider);
  const provider = await userProviderRepo.findOne({
    where: {
      user_id: userId,
      provider: AuthProvider.GITLAB,
    }
  });

  const headers: Record<string, string> = {};
  if (provider?.access_token) {
    headers['Authorization'] = `Bearer ${provider.access_token}`;
  } else {
    headers['PRIVATE-TOKEN'] = config.access_token;
  }

  const encodedMrIid = encodeURIComponent(mrIid);
  try {
    const { data } = await axios.delete(
      `${gitlabApiBaseUrl}/projects/${config.repo_id}/merge_requests/${encodedMrIid}/notes/${noteId}`,
      { headers }
    );
    return data;
  } catch (error) {
    if ((error as any).response?.status === 401 && headers['Authorization']) {
      console.log('[DEBUG] Token expired. FALLBACK to Project Access Token for user_id:', userId);
      const fallbackHeaders = { 'PRIVATE-TOKEN': config.access_token };
      const { data } = await axios.delete(
        `${gitlabApiBaseUrl}/projects/${config.repo_id}/merge_requests/${encodedMrIid}/notes/${noteId}`,
        { headers: fallbackHeaders }
      );
      return data;
    }
    throw new Error(getAxiosErrorMessage(error));
  }
}

export async function getMergeRequestComments(
	projectId: number,
	mrIid: string,
) {
	const config = await getConfig(projectId);
	const headers = { 'PRIVATE-TOKEN': config.access_token };
	const encodedMrIid = encodeURIComponent(mrIid);

	const [notesResponse, discussionsResponse] = await Promise.all([
		axios.get(
			`${gitlabApiBaseUrl}/projects/${config.repo_id}/merge_requests/${encodedMrIid}/notes`,
			{ headers },
		),
		axios.get(
			`${gitlabApiBaseUrl}/projects/${config.repo_id}/merge_requests/${encodedMrIid}/discussions`,
			{ headers },
		),
	]);

	const notes = Array.isArray(notesResponse.data) ? notesResponse.data : [];
	const discussions = Array.isArray(discussionsResponse.data) ? discussionsResponse.data : [];
	const discussionNotes = discussions.flatMap((discussion: any) =>
		Array.isArray(discussion?.notes) ? discussion.notes : [],
	);

	const merged = [...notes, ...discussionNotes];
	const uniqueById = new Map<number, any>();
	merged.forEach((note: any) => {
		if (note && Number.isFinite(Number(note.id))) {
			uniqueById.set(Number(note.id), note);
		}
	});

	return Array.from(uniqueById.values());
}

export async function getMergeRequests(projectId: number) {
	const config = await getConfig(projectId);
	const repo = AppDataSource.getRepository(GitlabMergeRequest);
	const reliableRows = await repo.find({
		where: {
			gitlab_config_id: config.id,
			gitlab_mr_iid: Not(IsNull()),
		},
		relations: ['author'],
		order: { created_at: 'DESC' },
	});

	if (reliableRows.length > 0) {
		return reliableRows;
	}

	return repo.find({
		where: { gitlab_config_id: config.id },
		relations: ['author'],
		order: { created_at: 'DESC' },
	});
}

export async function getPipelines(projectId: number) {
	const config = await getConfig(projectId);
	const repo = AppDataSource.getRepository(GitlabPipeline);

	const reliableRows = await repo.find({
		where: {
			gitlab_config_id: config.id,
			gitlab_pipeline_id: Not(IsNull()),
		},
		order: { ran_at: 'DESC' },
	});

	if (reliableRows.length > 0) {
		return reliableRows;
	}

	return repo.find({
		where: { gitlab_config_id: config.id },
		order: { ran_at: 'DESC' },
	});
}

export async function getPipelineJobs(projectId: number, pipelineId: string | number) {
	const config = await getConfig(projectId);
	const headers = { 'PRIVATE-TOKEN': config.access_token };
	
	// pipelineId could be either DB ID or GitLab Pipeline ID
	// Try to find by gitlab_pipeline_id first (if it looks like a GitLab ID)
	const pipelineRepo = AppDataSource.getRepository(GitlabPipeline);
	
	let pipeline: GitlabPipeline | null = null;
	
	// If pipelineId is a large number, it's likely a GitLab Pipeline ID
	const pipelineIdNum = typeof pipelineId === 'string' ? parseInt(pipelineId, 10) : pipelineId;
	
	if (pipelineIdNum > 2147483647) {
		// Definitely a GitLab Pipeline ID (exceeds INT_MAX)
		pipeline = await pipelineRepo.findOne({
			where: { gitlab_pipeline_id: String(pipelineIdNum), gitlab_config_id: config.id }
		});
	} else {
		// Could be DB ID, try that first
		pipeline = await pipelineRepo.findOne({
			where: { id: pipelineIdNum, gitlab_config_id: config.id }
		});
		
		// If not found and it looks like it could be a GitLab ID, try that
		if (!pipeline) {
			pipeline = await pipelineRepo.findOne({
				where: { gitlab_pipeline_id: String(pipelineIdNum), gitlab_config_id: config.id }
			});
		}
	}

	if (!pipeline || !pipeline.gitlab_pipeline_id) {
		throw new Error(`Pipeline ${pipelineId} not found or gitlab_pipeline_id is missing`);
	}

	const fetchPipelineJobs = async (gitlabPipelineId: string, gitlabProjectRef?: string): Promise<any[]> => {
		const projectRef = encodeURIComponent(gitlabProjectRef ?? config.repo_id);
		let page = 1;
		const allJobs: any[] = [];

		while (true) {
			const { data } = await axios.get(
				`${gitlabApiBaseUrl}/projects/${projectRef}/pipelines/${gitlabPipelineId}/jobs`,
				{
					headers,
					params: { per_page: 100, include_retried: true, page },
				},
			);

			const pageItems = Array.isArray(data) ? data : [];
			allJobs.push(...pageItems);
			if (pageItems.length < 100) {
				break;
			}
			page += 1;
		}

		return allJobs;
	};

	const fetchDownstreamPipelines = async (
		gitlabPipelineId: string,
	): Promise<Array<{ pipelineId: string; projectRef?: string }>> => {
		let page = 1;
		const downstream: Array<{ pipelineId: string; projectRef?: string }> = [];

		while (true) {
			const { data } = await axios.get(
				`${gitlabApiBaseUrl}/projects/${encodeURIComponent(config.repo_id)}/pipelines/${gitlabPipelineId}/bridges`,
				{
					headers,
					params: { per_page: 100, page },
				},
			);

			const bridges = Array.isArray(data) ? data : [];
			for (const bridge of bridges) {
				const downstreamId = bridge?.downstream_pipeline?.id;
				if (downstreamId != null) {
					downstream.push({
						pipelineId: String(downstreamId),
						projectRef:
							bridge?.downstream_pipeline?.project_id != null
								? String(bridge.downstream_pipeline.project_id)
								: undefined,
					});
				}
			}

			if (bridges.length < 100) {
				break;
			}
			page += 1;
		}

		return downstream;
	};

	const parentJobs = await fetchPipelineJobs(pipeline.gitlab_pipeline_id);
	const downstreamPipelines = await fetchDownstreamPipelines(pipeline.gitlab_pipeline_id);
	const downstreamJobsArrays = await Promise.all(
		downstreamPipelines.map(async ({ pipelineId: downstreamId, projectRef }) => {
			try {
				return await fetchPipelineJobs(downstreamId, projectRef);
			} catch {
				return [];
			}
		}),
	);

	const allJobs = [...parentJobs, ...downstreamJobsArrays.flat()];
	const uniqueJobs = Array.from(new Map(allJobs.map((job: any) => [job.id, job])).values());

	return uniqueJobs.map((job: any) => ({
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

type ChangedFileItem = {
	old_path: string;
	new_path: string;
	a_mode?: string | null;
	b_mode?: string | null;
	new_file?: boolean;
	renamed_file?: boolean;
	deleted_file?: boolean;
	diff?: string;
	too_large?: boolean;
};

export async function getChangedFiles(
	projectId: number,
	options: { mrIid?: string; commitSha?: string },
): Promise<ChangedFileItem[]> {
	const config = await getConfig(projectId);
	const headers = { 'PRIVATE-TOKEN': config.access_token };

	if (options.mrIid) {
		const mrIid = encodeURIComponent(options.mrIid);
		const { data } = await axios.get(
			`${gitlabApiBaseUrl}/projects/${config.repo_id}/merge_requests/${mrIid}/changes`,
			{ headers },
		);

		return (data?.changes ?? []) as ChangedFileItem[];
	}

	if (options.commitSha) {
		const commitSha = encodeURIComponent(options.commitSha);
		const { data } = await axios.get(
			`${gitlabApiBaseUrl}/projects/${config.repo_id}/repository/commits/${commitSha}/diff`,
			{ headers },
		);

		return (data ?? []) as ChangedFileItem[];
	}

	throw new Error('Either mr_iid or commit_sha is required');
}

export async function setMergeRequestFileViewed(
	projectId: number,
	mrIid: string,
	filePath: string,
	viewed: boolean,
	userId: number,
): Promise<{ synced: boolean; mode: 'gitlab' | 'local'; detail: string }> {
	const config = await getConfig(projectId);
	const userProviderRepo = AppDataSource.getRepository(UserProvider);
	const provider = await userProviderRepo.findOne({
		where: { user_id: userId, provider: AuthProvider.GITLAB },
	});

	const headers: Record<string, string> =
		provider?.access_token
			? { Authorization: `Bearer ${provider.access_token}` }
			: { 'PRIVATE-TOKEN': config.access_token };

	const encodedMrIid = encodeURIComponent(mrIid);
	const encodedPath = encodeURIComponent(filePath);
	const method = viewed ? 'post' : 'delete';

	const restCandidates = [
		`${gitlabApiBaseUrl}/projects/${config.repo_id}/merge_requests/${encodedMrIid}/viewed_files?path=${encodedPath}`,
		`${gitlabApiBaseUrl}/projects/${config.repo_id}/merge_requests/${encodedMrIid}/viewed?path=${encodedPath}`,
	];

	for (const url of restCandidates) {
		try {
			const response = await axios({
				method,
				url,
				headers,
				data: { path: filePath, viewed },
				validateStatus: () => true,
			});

			if ([200, 201, 202, 204].includes(response.status)) {
				return { synced: true, mode: 'gitlab', detail: 'Synced via REST viewed endpoint' };
			}
		} catch {
			// Continue to next strategy.
		}
	}

	const graphqlBase = process.env.GITLAB_BASE_URL ?? gitlabApiBaseUrl.replace(/\/api\/v4\/?$/, '');
	const graphqlUrl = `${graphqlBase.replace(/\/$/, '')}/api/graphql`;
	const projectPath = (() => {
		const repoUrl = config.gitlab_repo_url;
		if (repoUrl && repoUrl.includes('/')) {
			try {
				const parsed = new URL(repoUrl);
				return parsed.pathname.replace(/^\//, '').replace(/\.git$/, '');
			} catch {
				const cleaned = repoUrl.replace(/\.git$/, '');
				const idx = cleaned.indexOf('gitlab.com/');
				if (idx >= 0) return cleaned.slice(idx + 'gitlab.com/'.length);
			}
		}
		return String(config.repo_id);
	})();

	const graphqlMutations = [
		`mutation($projectPath: ID!, $iid: String!, $path: String!, $viewed: Boolean!) {
			markMergeRequestDiffFileViewed(input: { projectPath: $projectPath, iid: $iid, path: $path, viewed: $viewed }) { errors }
		}`,
		`mutation($projectPath: ID!, $iid: String!, $path: String!, $viewed: Boolean!) {
			mergeRequestSetFileViewed(input: { projectPath: $projectPath, iid: $iid, path: $path, viewed: $viewed }) { errors }
		}`,
		`mutation($projectPath: ID!, $iid: String!, $path: String!, $viewed: Boolean!) {
			mergeRequestSetViewed(input: { projectPath: $projectPath, iid: $iid, path: $path, viewed: $viewed }) { errors }
		}`,
	];

	for (const mutation of graphqlMutations) {
		try {
			const response = await axios.post(
				graphqlUrl,
				{
					query: mutation,
					variables: {
						projectPath,
						iid: String(mrIid),
						path: filePath,
						viewed,
					},
				},
				{
					headers: { ...headers, 'Content-Type': 'application/json' },
					validateStatus: () => true,
				},
			);

			if (response.status !== 200) {
				continue;
			}

			const errors = response.data?.errors;
			if (Array.isArray(errors) && errors.length > 0) {
				continue;
			}

			if (response.data?.data) {
				return { synced: true, mode: 'gitlab', detail: 'Synced via GraphQL viewed mutation' };
			}
		} catch {
			// Continue to fallback.
		}
	}

	return {
		synced: false,
		mode: 'local',
		detail: 'GitLab does not expose a compatible viewed-file API for this token/version',
	};
}

export async function syncVulnerabilities(projectId: number): Promise<number> {
	const config = await getConfig(projectId);
	const headers = { 'PRIVATE-TOKEN': config.access_token };

	const fetchVulnerabilities = async (): Promise<any[]> => {
		const endpoints = [
			`${gitlabApiBaseUrl}/projects/${config.repo_id}/vulnerability_findings`,
			`${gitlabApiBaseUrl}/projects/${config.repo_id}/vulnerabilities`,
		];
		let lastError: unknown = null;

		for (const endpoint of endpoints) {
			try {
				const { data } = await axios.get(endpoint, {
					headers,
					params: { per_page: 100 },
				});
				if (Array.isArray(data)) {
					return data;
				}
				return [];
			} catch (error) {
				lastError = error;
			}
		}

		throw lastError;
	};

	try {
		const data = await fetchVulnerabilities();
		const repo = AppDataSource.getRepository(Vulnerability);
		let saved = 0;

		for (const item of data) {
			const title = item.title || item.name || 'GitLab vulnerability';
			const description = item.description || item.message || '';
			const fingerprint =
				item.id ||
				item.uuid ||
				item.location_fingerprint ||
				`${config.id}_${title}`;
			const severity = mapSeverity(item.severity);
			const scanner = mapScanner(item.scanner?.name || item.report_type || item.report?.type || '');
			const cve =
				item.identifiers?.find((i: any) => String(i?.type || '').toLowerCase() === 'cve')?.value ||
				item.cve ||
				null;

			const exists = await repo.findOne({
				where: { gitlab_config_id: config.id, fingerprint },
			});

			if (exists) {
				exists.title = title;
				exists.description = description;
				exists.severity = severity;
				exists.scanner = scanner;
				exists.cve = cve;
				await repo.save(exists);
				continue;
			}

			await repo.save({
				gitlab_config_id: config.id,
				fingerprint,
				external_finding_id: item.id || item.uuid || null,
				title,
				description,
				severity,
				scanner,
				cve,
				status: VulnerabilityStatus.OPEN,
			});
			saved++;
		}

		return saved;
	} catch (error: any) {
		const status = error?.response?.status;
		const endpoint = error?.config?.url;
		const normalizedStatus = Number.isFinite(Number(status)) ? Number(status) : null;
		const normalizedMessage =
			error?.response?.data?.message || error?.response?.data?.error || error?.message || 'Unknown error';

		if (normalizedStatus === 403) {
			console.warn('Skip vulnerability sync due to GitLab permission:', {
				status: normalizedStatus,
				endpoint,
				message: normalizedMessage,
			});
			return 0;
		}

		console.error('Error syncing vulnerabilities:', {
			status: normalizedStatus,
			endpoint,
			message: normalizedMessage,
		});
		if (error?.response) {
			const responseStatus = error.response.status;
			const message = error.response.data?.message || error.response.data?.error || 'Unknown error';
			throw new Error(`GitLab API error (${responseStatus}): ${message}`);
		}
		throw new Error(`Lỗi khi đồng bộ vulnerabilities: ${error?.message || 'Unknown error'}`);
	}
}
// Hàm helper: Map severity từ GitLab sang enum
function mapSeverity(gitlabSeverity: string | null | undefined): VulnerabilitySeverity {
  const map: Record<string, VulnerabilitySeverity> = {
    'critical': VulnerabilitySeverity.CRITICAL,
    'high': VulnerabilitySeverity.HIGH,
    'medium': VulnerabilitySeverity.MEDIUM,
    'low': VulnerabilitySeverity.LOW,
    'info': VulnerabilitySeverity.LOW,
  };
	if (!gitlabSeverity) return VulnerabilitySeverity.MEDIUM;
	return map[String(gitlabSeverity).toLowerCase()] || VulnerabilitySeverity.MEDIUM;
}

// Helper function: Map scanner name to enum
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
		
		const repo = AppDataSource.getRepository(Vulnerability);
		let saved = 0;
		
		for (const item of vulnerabilities) {
			// Tạo fingerprint từ file + line + rule id
			const fingerprint = `${item.file}:${item.start_line}:${item.id || item.cwe?.split('/')[0] || 'unknown'}`;
			
			// Map severity
			const severity = mapSeverity(item.severity || 'medium');
			
			// Map scanner type (Semgrep = SAST)
			const scanner = item.scanner?.name ? mapScanner(item.scanner.name) : VulnerabilityScanner.SAST;
			
			// Get CWE/CVE if available
			const cve = item.cwe ? item.cwe.split('/')[0] : null;
			
			// Check fingerprint đã tồn tại hay chưa
			const exists = await repo.findOne({
				where: { gitlab_config_id: config.id, fingerprint: fingerprint },
			});
			
			if (exists) {
				// Update existing
				exists.title = item.title || item.message || 'SAST Finding';
				exists.description = item.description || `File: ${item.file}, Lines: ${item.start_line}-${item.end_line}`;
				exists.severity = severity;
				exists.scanner = scanner;
				exists.cve = cve;
				await repo.save(exists);
			} else {
				// Create new
				await repo.save({
					gitlab_config_id: config.id,
					fingerprint: fingerprint,
					external_finding_id: item.id,
					title: item.title || item.message || 'SAST Finding',
					description: item.description || `File: ${item.file}, Lines: ${item.start_line}-${item.end_line}`,
					severity: severity,
					scanner: scanner,
					cve: cve,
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

export async function getMergeRequestSummary(projectId: number, mrIid: string) {
  const config = await getConfig(projectId);
  const headers = { 'PRIVATE-TOKEN': config.access_token };
  const encodedMrIid = encodeURIComponent(mrIid);
  const gbUrl = process.env.GITLAB_API_BASE_URL || 'https://gitlab.com/api/v4';

	const normalizePipelineStatus = (status?: string | null): PipelineStatus | null => {
		const normalized = String(status ?? '').toLowerCase();
		if (normalized === 'success' || normalized === 'skipped') return PipelineStatus.SUCCESS;
		if (normalized === 'failed' || normalized === 'canceled') return PipelineStatus.FAILED;
		if (
			normalized === 'running' ||
			normalized === 'pending' ||
			normalized === 'created' ||
			normalized === 'preparing' ||
			normalized === 'waiting_for_resource' ||
			normalized === 'manual'
		) {
			return PipelineStatus.RUNNING;
		}
		return null;
	};
  
  const [mrResponse, commitsResponse, changesResponse, pipelinesResponse] = await Promise.all([
    axios.get(`${gbUrl}/projects/${config.repo_id}/merge_requests/${encodedMrIid}`, { headers }),
    axios.get(`${gbUrl}/projects/${config.repo_id}/merge_requests/${encodedMrIid}/commits`, { headers, params: { per_page: 100 } }),
    axios.get(`${gbUrl}/projects/${config.repo_id}/merge_requests/${encodedMrIid}/changes`, { headers }),
    axios.get(`${gbUrl}/projects/${config.repo_id}/merge_requests/${encodedMrIid}/pipelines`, { headers, params: { per_page: 100 } })
  ]);
  
  const commitsCountHeader = Number(commitsResponse.headers?.['x-total']);
  const pipelinesCountHeader = Number(pipelinesResponse.headers?.['x-total']);
  const changes = Array.isArray(changesResponse.data?.changes) ? changesResponse.data.changes : [];
	const pipelineRows = Array.isArray(pipelinesResponse.data) ? pipelinesResponse.data : [];
	const headPipeline = mrResponse.data?.head_pipeline ?? null;
	const latestPipeline = headPipeline || pipelineRows[0] || null;
	const latestPipelineId = Number(latestPipeline?.id);
	const latestPipelineStatus = normalizePipelineStatus(latestPipeline?.status);
  
  return {
    id: mrResponse.data?.id,
    iid: mrResponse.data?.iid,
    title: mrResponse.data?.title,
    description: mrResponse.data?.description ?? '',
    state: String(mrResponse.data?.state ?? '').toUpperCase(),
    source_branch: mrResponse.data?.source_branch ?? null,
    target_branch: mrResponse.data?.target_branch ?? null,
    sha: mrResponse.data?.sha ?? null,
    web_url: mrResponse.data?.web_url ?? null,
    updated_at: mrResponse.data?.updated_at ?? null,
		pipeline_id: Number.isFinite(latestPipelineId) ? latestPipelineId : null,
		pipeline_status: latestPipelineStatus,
		pipeline_updated_at: latestPipeline?.updated_at ?? null,
    commits_count: Number.isFinite(commitsCountHeader) ? commitsCountHeader : (Array.isArray(commitsResponse.data) ? commitsResponse.data.length : 0),
		pipelines_count: Number.isFinite(pipelinesCountHeader) ? pipelinesCountHeader : pipelineRows.length,
    changes_count: changes.length,
      force_remove_source_branch: mrResponse.data?.force_remove_source_branch ?? false,
      squash: mrResponse.data?.squash ?? false,
      has_conflicts: mrResponse.data?.has_conflicts ?? false,
    };
  }

export async function getMergeRequestCommits(projectId: number, mrIid: string) {
  const config = await getConfig(projectId);
  const headers = { 'PRIVATE-TOKEN': config.access_token };
  const encodedMrIid = encodeURIComponent(mrIid);
  const gbUrl = process.env.GITLAB_API_BASE_URL || 'https://gitlab.com/api/v4';

  let allCommits: any[] = [];
  let page = 1;
  const perPage = 100;

  while (true) {
    const response = await axios.get(`${gbUrl}/projects/${config.repo_id}/merge_requests/${encodedMrIid}/commits`, {
      headers,
      params: { per_page: perPage, page }
    });
    
    if (response.data && Array.isArray(response.data)) {
      allCommits = allCommits.concat(response.data);
    }
    
    // If returned count is less than per_page, then we've reached the last page
    if (!response.data || !Array.isArray(response.data) || response.data.length < perPage) {
      break;
    }
    page++;
    
    // Giới hạn fetch tối đa 10 trang (1000 commits) để tránh kẹt server
    if (page > 10) break;
  }
  
  return allCommits;
}

export async function getMergeRequestPipelines(projectId: number, mrIid: string) {
  const config = await getConfig(projectId);
  const headers = { 'PRIVATE-TOKEN': config.access_token };
  const encodedMrIid = encodeURIComponent(mrIid);
  const gbUrl = process.env.GITLAB_API_BASE_URL || 'https://gitlab.com/api/v4';

  let allPipelines: any[] = [];
  let page = 1;
  const perPage = 100;

  while (true) {
    const response = await axios.get(`${gbUrl}/projects/${config.repo_id}/merge_requests/${encodedMrIid}/pipelines`, {
      headers,
      params: { per_page: perPage, page }
    });

    if (response.data && Array.isArray(response.data)) {
      allPipelines = allPipelines.concat(response.data);
    }
    
    if (!response.data || !Array.isArray(response.data) || response.data.length < perPage) {
      break;
    }
    page++;
    
    // Giới hạn max 500 pipelines
    if (page > 5) break;
  }
  
  return allPipelines;
}

export async function updateMergeRequest(projectId: number, mrIid: string, payload: any, userId: number) {
  const config = await getConfig(projectId);
  const userProviderRepo = AppDataSource.getRepository(UserProvider);
  const provider = await userProviderRepo.findOne({ where: { user_id: userId, provider: AuthProvider.GITLAB } });
  
  const headers: Record<string, string> = {};
  if (provider?.access_token) { 
    headers['Authorization'] = 'Bearer ' + provider.access_token; 
  } else { 
    headers['PRIVATE-TOKEN'] = config.access_token; 
  }
  
  const encodedMrIid = encodeURIComponent(mrIid);
  const gbUrl = process.env.GITLAB_API_BASE_URL || 'https://gitlab.com/api/v4';
  const apiUrl = `${gbUrl}/projects/${config.repo_id}/merge_requests/${encodedMrIid}`;
  
  try {
    const { data } = await axios.put(apiUrl, payload, { headers });
    return data;
  } catch (error: any) {
    if (headers['Authorization'] && error.response?.status === 401) {
      delete headers['Authorization']; 
      headers['PRIVATE-TOKEN'] = config.access_token;
      const { data } = await axios.put(apiUrl, payload, { headers });
      return data;
    }
    throw error;
  }
}

export async function closeMergeRequest(projectId: number, mrIid: string, userId: number) {
  return await updateMergeRequest(projectId, mrIid, { state_event: 'close' }, userId);
}

export async function reopenMergeRequest(projectId: number, mrIid: string, userId: number) {
  return await updateMergeRequest(projectId, mrIid, { state_event: 'reopen' }, userId);
}

export async function mergeMergeRequest(projectId: number, mrIid: string, payload: any, userId: number) {
  const config = await getConfig(projectId);
  const userProviderRepo = AppDataSource.getRepository(UserProvider);
  const provider = await userProviderRepo.findOne({ where: { user_id: userId, provider: AuthProvider.GITLAB } });

  const headers: Record<string, string> = {};
  if (provider?.access_token) {
    headers['Authorization'] = 'Bearer ' + provider.access_token;
  } else {
    headers['PRIVATE-TOKEN'] = config.access_token;
  }

  const { data } = await axios.put(
    `${gitlabApiBaseUrl}/projects/${config.repo_id}/merge_requests/${mrIid}/merge`,
    payload,
    { headers }
  );
  return data;
}





