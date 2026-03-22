import {Request,Response } from 'express'
import { AppDataSource } from '../config/database'
import { GitlabConfig } from '../models/gitlab-config.model'
import { Vulnerability, VulnerabilityStatus, VulnerabilitySeverity, VulnerabilityScanner } from '../models/vulnerability.model'
import * as gitlabService from '../services/gitlab.service'
export class GitlabController {
    // POST /api/gitlab/config/:projectID
    async saveConfig(req: Request, res: Response): Promise<Response> {
    try{
        const projectID = Number(req.params.projectId);
      const body = (req.body ?? {}) as any;
        const gitlab_repo_url = body.gitlab_repo_url ?? body.gitlabRepoUrl;
        const access_token = body.access_token ?? body.accessToken;
        const repo_id = body.repo_id ?? body.repoId;
        const token_expires_at = body.token_expires_at ?? body.tokenExpiresAt;

        console.log('GitLab config save request', { projectID, gitlab_repo_url, access_token: access_token ? '***' : null, repo_id, token_expires_at });

        // Validate input
        if (!gitlab_repo_url || !access_token || !repo_id) {
            return res.status(400).json({ message: 'bắt buộc có gitlab_repo_url, access_token và repo_id' });
        }

        let parsedTokenExpiresAt: Date | null = null;
        if (token_expires_at !== undefined && token_expires_at !== null && token_expires_at !== '') {
          const candidate = new Date(token_expires_at);
          if (Number.isNaN(candidate.getTime())) {
            return res.status(400).json({ message: 'token_expires_at không hợp lệ (ISO date)' });
          }
          parsedTokenExpiresAt = candidate;
        }

        const repo =AppDataSource.getRepository(GitlabConfig);
        let config = await repo.findOneBy({project_id: projectID});
        if (config) {
            //đã có config → update
            config.gitlab_repo_url = gitlab_repo_url;
            config.access_token = access_token;
            config.repo_id = repo_id;
            config.token_expires_at = parsedTokenExpiresAt;
            await repo.save(config);
            return res.status(200).json({ message: 'Cập nhật config GitLab thành công' });
        }
        //chưa có config → tạo mới
        config = repo.create({
            project_id: projectID,
            gitlab_repo_url,
            access_token,
            repo_id,
            token_expires_at: parsedTokenExpiresAt,
        });
        await repo.save(config);
        return res.status(201).json({ message: 'Lưu config GitLab thành công' });
    }catch(error){
        console.error('Lỗi khi lưu config GitLab:', error);
        return res.status(500).json({ message: 'Lỗi server' });
    }
    }
    // GET /api/gitlab/config/:projectID
    async getConfig(req: Request, res: Response): Promise<Response> {
        try{
            const projectID = Number(req.params.projectId);
            const repo = AppDataSource.getRepository(GitlabConfig);
            const config = await repo.findOneBy({project_id: projectID});
            if (!config) {
                return res.status(404).json({ message: 'Không tìm thấy config GitLab cho dự án này' });
            }
            //Destructuring để loại bỏ access_token khỏi response, chỉ trả về phần còn lại của config
            const { access_token, ...configWithoutToken } = config;
            return res.status(200).json(configWithoutToken);
        }catch(error){
            console.error('Lỗi khi lấy config GitLab:', error);
            return res.status(500).json({ message: 'Lỗi server' });
        }
}
  // POST /api/gitlab/sync/:projectId  → sync tất cả cùng lúc
  async syncAll(req: Request, res: Response): Promise<Response> {
    try {
      const result = await gitlabService.syncAll(Number(req.params.projectId));
      return res.status(200).json({ message: 'Đồng bộ GitLab thành công', synced: result });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Lỗi sync';
      return res.status(500).json({ message });
    }
  }

  // POST /api/gitlab/sync/:projectId/commits  → chỉ sync commits
  async syncCommits(req: Request, res: Response): Promise<Response> {
    try {
      const saved = await gitlabService.syncCommits(Number(req.params.projectId));
      return res.status(200).json({ message: `Đã sync ${saved} commits mới` });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Lỗi sync commits';
      return res.status(500).json({ message });
    }
  }

  // POST /api/gitlab/sync/:projectId/merge-requests
  async syncMergeRequests(req: Request, res: Response): Promise<Response> {
    try {
      const saved = await gitlabService.syncMergeRequests(Number(req.params.projectId));
      return res.status(200).json({ message: `Đã sync ${saved} merge requests` });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Lỗi sync MRs';
      return res.status(500).json({ message });
    }
  }

  // POST /api/gitlab/sync/:projectId/pipelines
  async syncPipelines(req: Request, res: Response): Promise<Response> {
    try {
      const saved = await gitlabService.syncPipelines(Number(req.params.projectId));
      return res.status(200).json({ message: `Đã sync ${saved} pipelines` });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Lỗi sync pipelines';
      return res.status(500).json({ message });
    }
  }

  // POST /api/gitlab/sync/:projectId/events
  async syncProjectEvents(req: Request, res: Response): Promise<Response> {
    try {
      const projectId = Number(req.params.projectId);
      const perPage = req.query.per_page ? Number(req.query.per_page) : undefined;
      const page = req.query.page ? Number(req.query.page) : undefined;
      const saved = await gitlabService.syncProjectEvents(projectId, { perPage, page });
      return res.status(200).json({ message: `Đã sync ${saved} project events mới`, count: saved });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Lỗi sync project events";
      return res.status(500).json({ message });
    }
  }
    // GET /api/gitlab/:projectId/commits
  async getCommits(req: Request, res: Response): Promise<Response> {
    try {
      const data = await gitlabService.getCommits(Number(req.params.projectId));
      return res.status(200).json(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Lỗi lấy commits';
      return res.status(500).json({ message });
    }
  }

  // GET /api/gitlab/:projectId/merge-requests
  async getMergeRequests(req: Request, res: Response): Promise<Response> {
    try {
      const data = await gitlabService.getMergeRequests(Number(req.params.projectId));
      return res.status(200).json(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Lỗi lấy MRs';
      return res.status(500).json({ message });
    }
  }

  // GET /api/gitlab/:projectId/pipelines
  async getPipelines(req: Request, res: Response): Promise<Response> {
    try {
      const data = await gitlabService.getPipelines(Number(req.params.projectId));
      return res.status(200).json(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Lỗi lấy pipelines';
      return res.status(500).json({ message });
    }
  }

  // GET /api/gitlab/:projectId/events
  async getProjectEvents(req: Request, res: Response): Promise<Response> {
    try {
      const data = await gitlabService.getProjectEvents(Number(req.params.projectId));
      return res.status(200).json(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Lỗi lấy project events";
      return res.status(500).json({ message });
    }
  }
    // GET /api/gitlab/:projectId/vulnerabilities?severity=CRITICAL&status=OPEN
  async getVulnerabilities(req: Request, res: Response): Promise<Response> {
    try {
      const projectId = Number(req.params.projectId);
      const configRepo = AppDataSource.getRepository(GitlabConfig);
      const config = await configRepo.findOneBy({ project_id: projectId });

      if (!config) {
        return res.status(404).json({ message: 'Chưa cấu hình GitLab cho project này' });
      }

      const vulnRepo = AppDataSource.getRepository(Vulnerability);
      // Xây dựng điều kiện lọc linh hoạt từ query params
      const where: any = { gitlab_config_id: config.id };
      if (req.query.severity) where.severity = req.query.severity;
      if (req.query.status) where.status = req.query.status;

      const data = await vulnRepo.find({ where, order: { detected_at: 'DESC' } });
      return res.status(200).json(data);
    } catch (error) {
      return res.status(500).json({ message: 'Lỗi lấy vulnerabilities' });
    }
  }

  // PATCH /api/gitlab/vulnerabilities/:id
  async updateVulnerability(req: Request, res: Response): Promise<Response> {
    try {
      const repo = AppDataSource.getRepository(Vulnerability);
      const vuln = await repo.findOneBy({ id: Number(req.params.id) });

      if (!vuln) {
        return res.status(404).json({ message: 'Không tìm thấy vulnerability' });
      }

      const { status, assigned_to, due_date } = req.body;
      // Chỉ cập nhật field nào được gửi lên, field nào không gửi thì giữ nguyên
      if (status) vuln.status = status as VulnerabilityStatus;
      if (assigned_to !== undefined) vuln.assigned_to = assigned_to;
      if (due_date !== undefined) vuln.due_date = due_date;

      await repo.save(vuln);
      return res.status(200).json(vuln);
    } catch (error) {
      return res.status(500).json({ message: 'Lỗi cập nhật vulnerability' });
    }
  }
  // POST /api/gitlab/webhook/:projectId
async handleWebhook(req: Request, res: Response): Promise<Response> {
  try {
    const projectId = Number(req.params.projectId);
    const eventType = req.headers['x-gitlab-event'] as string;

    let result: any = { event: eventType };

    if (eventType === 'Push Hook' || eventType === 'Tag Push Hook') {
      const saved = await gitlabService.syncCommits(projectId);
      result.commits_synced = saved;
    } else if (eventType === 'Merge Request Hook') {
      const saved = await gitlabService.syncMergeRequests(projectId);
      result.merge_requests_synced = saved;
    } else if (eventType === 'Pipeline Hook') {
      const saved = await gitlabService.syncPipelines(projectId);
      result.pipelines_synced = saved;
    } else {
      // Event không xử lý - trả 200 để GitLab không retry
      result.message = `Event "${eventType}" received but not handled`;
    }

    return res.status(200).json({ message: 'Webhook processed successfully', ...result });
  } catch (error) {
    console.error('Webhook error:', error);
    const message = error instanceof Error ? error.message : 'Webhook processing failed';
    return res.status(500).json({ message });
  }
}
// POST /api/gitlab/sync/:projectId/vulnerabilities - Manual trigger
async syncVulnerabilities(req: Request, res: Response): Promise<Response> {
  try {
    const projectId = Number(req.params.projectId);
    const saved = await gitlabService.syncVulnerabilities(projectId);
    return res.status(200).json({ 
      message: `Synced ${saved} new vulnerabilities`,
      count: saved 
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Lỗi sync vulnerabilities';
    return res.status(500).json({ message });
  }
}

// POST /api/gitlab/webhook-mock/:projectId - Mock webhook để test (dùng cho sinh viên)
async handleWebhookMock(req: Request, res: Response): Promise<Response> {
  try {
    const projectId = Number(req.params.projectId);
    
    // Gọi mock sync vulnerabilities
    const saved = await this.createMockVulnerabilities(projectId);
    
    return res.status(200).json({ 
      message: 'Mock webhook processed successfully',
      vulnerabilities_synced: saved,
      note: 'Đây là mock data cho testing, không từ GitLab API thực'
    });
  } catch (error) {
    console.error('Mock webhook error:', error);
    const message = error instanceof Error ? error.message : 'Mock webhook processing failed';
    return res.status(500).json({ message });
  }
}

// POST /api/gitlab/sync-mock/:projectId - Manual mock sync để tạo sample vulnerabilities
async syncVulnerabilitiesMock(req: Request, res: Response): Promise<Response> {
  try {
    const projectId = Number(req.params.projectId);
    const saved = await this.createMockVulnerabilities(projectId);
    return res.status(200).json({ 
      message: `Created ${saved} mock vulnerabilities for testing`,
      count: saved,
      note: 'Sample data - for testing only'
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Lỗi tạo mock vulnerabilities';
    return res.status(500).json({ message });
  }
}

// Helper: Tạo sample vulnerabilities cho testing
private async createMockVulnerabilities(projectId: number): Promise<number> {
  try {
    // Lấy config Git Lab 
    const configRepo = AppDataSource.getRepository(GitlabConfig);
    const config = await configRepo.findOne({ where: { project_id: projectId } });
    
    if (!config) {
      throw new Error(`Không tìm thấy GitLab config cho project ${projectId}`);
    }

    // Sample vulnerabilities data
    const mockVulnerabilities = [
      {
        title: '[DEMO] SQL Injection in Login Form',
        description: 'Potential SQL injection vulnerability detected in authentication module. Input validation is missing.',
        severity: 'high',
        scanner: 'semgrep',
        cve: 'CVE-2024-1234'
      },
      {
        title: '[DEMO] Cross-Site Scripting (XSS) in Comments',
        description: 'XSS vulnerability found in user comment field. HTML/JavaScript injection possible.',
        severity: 'medium',
        scanner: 'eslint-plugin-security',
        cve: null
      },
      {
        title: '[DEMO] Hardcoded Credentials in Config',
        description: 'Database credentials found hardcoded in configuration file.',
        severity: 'critical',
        scanner: 'gitguardian',
        cve: 'CVE-2024-5678'
      },
      {
        title: '[DEMO] Weak Password Policy',
        description: 'Password policy allows weak passwords (less than 8 characters).',
        severity: 'low',
        scanner: 'custom-rule',
        cve: null
      },
      {
        title: '[DEMO] Missing CSRF Token',
        description: 'Forms are missing CSRF token protection. Attackers can perform unauthorized actions.',
        severity: 'high',
        scanner: 'semgrep',
        cve: 'CVE-2024-9012'
      }
    ];

    const vulnRepo = AppDataSource.getRepository(Vulnerability);
    let saved = 0;

    // Helper: Map severity string to enum
    const mapSeverity = (severity: string): VulnerabilitySeverity => {
      const map: Record<string, VulnerabilitySeverity> = {
        'critical': VulnerabilitySeverity.CRITICAL,
        'high': VulnerabilitySeverity.HIGH,
        'medium': VulnerabilitySeverity.MEDIUM,
        'low': VulnerabilitySeverity.LOW,
      };
      return map[severity.toLowerCase()] || VulnerabilitySeverity.MEDIUM;
    };

    // Helper: Map scanner name to enum
    const mapScanner = (scannerName: string): VulnerabilityScanner | null => {
      const map: Record<string, VulnerabilityScanner> = {
        'semgrep': VulnerabilityScanner.SAST,
        'eslint-plugin-security': VulnerabilityScanner.SAST,
        'gitguardian': VulnerabilityScanner.SECRET,
      };
      return map[scannerName.toLowerCase()] || null;
    };

    for (const item of mockVulnerabilities) {
      const fingerprint = `mock_${projectId}_${item.title}`;
      
      // Check xem đã có chưa để tránh trùng
      const exists = await vulnRepo.findOne({
        where: { 
          gitlab_config_id: config.id, 
          fingerprint: fingerprint 
        },
      });

      if (!exists) {
        const newVuln = vulnRepo.create({
          gitlab_config_id: config.id,
          fingerprint: fingerprint,
          external_finding_id: `mock-${Date.now()}-${saved}`,
          title: item.title,
          description: item.description,
          severity: mapSeverity(item.severity),
          scanner: mapScanner(item.scanner),
          cve: item.cve,
          status: VulnerabilityStatus.OPEN,
        } as any);
        await vulnRepo.save(newVuln);
        saved++;
      }
    }

    return saved;
  } catch (error) {
    console.error('Error creating mock vulnerabilities:', error);
    throw error;
  }
}
}

