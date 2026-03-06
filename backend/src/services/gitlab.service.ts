import axios from 'axios';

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
