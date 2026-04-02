import {Request,Response } from 'express'
import { AppDataSource } from '../config/database'
import { GitlabConfig } from '../models/gitlab-config.model'
import { Project } from '../models/project.model'
import { GitlabIssue } from '../models/gitlab-issue.model'
import { Vulnerability, VulnerabilityStatus, VulnerabilitySeverity, VulnerabilityScanner } from '../models/vulnerability.model'
import * as gitlabService from '../services/gitlab.service'
import { emitProjectActivityChanged } from '../socket/team-realtime.socket'

function extractLocationFromFingerprint(fingerprint: string | null): { file: string | null; line: number | null } {
  if (!fingerprint) return { file: null, line: null };
  const [file, line] = fingerprint.split(':');
  return {
    file: file ?? null,
    line: Number.isFinite(Number(line)) ? Number(line) : null,
  };
}

function detectIssueType(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes('path traversal') || lower.includes('path.join') || lower.includes('path.resolve')) return 'Path Traversal';
  if (lower.includes('sql injection')) return 'SQL Injection';
  if (lower.includes('cross-site scripting') || lower.includes('xss')) return 'Cross-Site Scripting (XSS)';
  if (lower.includes('tls') || lower.includes('rejectunauthorized') || lower.includes('node_tls_reject_unauthorized')) return 'Insecure TLS Configuration';
  if (lower.includes('prototype') || lower.includes('remote-property-injection') || lower.includes('object notation')) return 'Property Injection / Prototype Pollution';
  return 'Security Misconfiguration';
}

function getRiskSummary(issueType: string): string {
  if (issueType === 'Path Traversal') return 'Nguoi tan cong co the truy cap file ngoai thu muc cho phep.';
  if (issueType === 'SQL Injection') return 'Du lieu nhap vao co the thao tac cau lenh SQL.';
  if (issueType === 'Cross-Site Scripting (XSS)') return 'Co the chen script doc hai vao giao dien nguoi dung.';
  if (issueType === 'Insecure TLS Configuration') return 'Ket noi ma hoa co the bi nghe len hoac gia mao (MITM).';
  if (issueType === 'Property Injection / Prototype Pollution') return 'User co the sua thuoc tinh ngoai y muon va gay loi logic he thong.';
  return 'Ton tai rui ro bao mat can duoc xu ly som.';
}

function getFixHint(issueType: string): string {
  if (issueType === 'Path Traversal') return 'Validate ten file, chuan hoa duong dan va chan truy cap ra ngoai thu muc upload.';
  if (issueType === 'SQL Injection') return 'Dung query parameterized, khong noi chuoi SQL truc tiep tu input.';
  if (issueType === 'Cross-Site Scripting (XSS)') return 'Escape/sanitize input output va dung CSP khi can.';
  if (issueType === 'Insecure TLS Configuration') return 'Khong tat TLS verification trong production; loai bo rejectUnauthorized=false.';
  if (issueType === 'Property Injection / Prototype Pollution') return 'Chi map cac field whitelist, khong gan key dong truc tiep tu request vao object.';
  return 'Raf soat code tai vi tri canh bao va ap dung secure coding guideline.';
}

function shortText(value: string, max = 120): string {
  if (!value) return '';
  if (value.length <= max) return value;
  return `${value.slice(0, max - 3)}...`;
}
export class GitlabController {
    // POST /api/gitlab/config/:projectID
    async saveConfig(req: Request, res: Response): Promise<Response> {
    try{
        const projectID = Number(req.params.projectId);
      const {gitlab_repo_url, access_token, repo_id, token_expires_at} = (req.body ?? {}) as any;
        // Validate input
        if (!gitlab_repo_url || !access_token || !repo_id) {
            return res.status(400).json({ message: 'bắt buộc có gitlab_repo_url, access_token và repo_id ' });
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

  // GET /api/gitlab/webhook/:projectId
  async getProjectWebhooks(req: Request, res: Response): Promise<Response> {
    try {
      const projectId = Number(req.params.projectId);
      const data = await gitlabService.getProjectWebhooks(projectId);
      return res.status(200).json(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Lỗi lấy GitLab webhooks';
      return res.status(500).json({ message });
    }
  }

  // POST /api/gitlab/webhook/:projectId/create
  async createProjectWebhook(req: Request, res: Response): Promise<Response> {
    try {
      const projectId = Number(req.params.projectId);
      const payload = (req.body ?? {}) as {
        name?: string;
        triggers?: Record<string, boolean>;
      };
      const data = await gitlabService.createOrEnsureProjectWebhook(projectId, {
        name: typeof payload.name === 'string' ? payload.name : undefined,
        triggers: payload.triggers,
      });
      const status = data.created ? 201 : 200;
      return res.status(status).json(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Lỗi tạo GitLab webhook';
      return res.status(500).json({ message });
    }
  }

  // PUT /api/gitlab/webhook/:projectId/:hookId
  async updateProjectWebhook(req: Request, res: Response): Promise<Response> {
    try {
      const projectId = Number(req.params.projectId);
      const hookId = Number(req.params.hookId);
      const payload = (req.body ?? {}) as {
        name?: string;
        triggers?: Record<string, boolean>;
      };

      if (!Number.isFinite(hookId)) {
        return res.status(400).json({ message: 'Invalid hook id' });
      }

      const data = await gitlabService.updateProjectWebhook(projectId, hookId, {
        name: typeof payload.name === 'string' ? payload.name : undefined,
        triggers: payload.triggers,
      });
      return res.status(200).json(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Lỗi cập nhật GitLab webhook';
      return res.status(500).json({ message });
    }
  }

  // DELETE /api/gitlab/webhook/:projectId/:hookId
  async deleteProjectWebhook(req: Request, res: Response): Promise<Response> {
    try {
      const projectId = Number(req.params.projectId);
      const hookId = Number(req.params.hookId);

      if (!Number.isFinite(hookId)) {
        return res.status(400).json({ message: 'Invalid hook id' });
      }

      const data = await gitlabService.deleteProjectWebhook(projectId, hookId);
      return res.status(200).json(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Lỗi xoá GitLab webhook';
      return res.status(500).json({ message });
    }
  }

  // POST /api/gitlab/webhook/:projectId/:hookId/test
  async testProjectWebhook(req: Request, res: Response): Promise<Response> {
    try {
      const projectId = Number(req.params.projectId);
      const hookId = Number(req.params.hookId);
      const trigger =
        typeof req.body?.trigger === 'string' && req.body.trigger.trim().length > 0
          ? req.body.trigger.trim()
          : 'push_events';

      if (!Number.isFinite(hookId)) {
        return res.status(400).json({ message: 'Invalid hook id' });
      }

      const data = await gitlabService.testProjectWebhook(projectId, hookId, trigger);
      return res.status(200).json(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Lỗi test GitLab webhook';
      return res.status(500).json({ message });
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

  // GET /api/gitlab/:projectId/commits/:sha
  async getCommitDetails(req: Request, res: Response): Promise<Response> {
    try {
      const projectId = Number(req.params.projectId);
      const sha = String(req.params.sha || '').trim();
      if (!Number.isFinite(projectId) || !sha) {
        return res.status(400).json({ message: 'projectId hoặc sha không hợp lệ' });
      }
      const data = await gitlabService.getCommitDetails(projectId, sha);
      return res.status(200).json(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Lỗi lấy chi tiết commit';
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

  // GET /api/gitlab/:projectId/pipelines/:pipelineId/jobs
  async getPipelineJobs(req: Request, res: Response): Promise<Response> {
    try {
      const projectId = Number(req.params.projectId);
      const pipelineId = Number(req.params.pipelineId);
      if (!Number.isFinite(projectId) || !Number.isFinite(pipelineId)) {
        return res.status(400).json({ message: 'projectId hoặc pipelineId không hợp lệ' });
      }
      const jobs = await gitlabService.getPipelineJobs(projectId, pipelineId);
      return res.status(200).json(jobs);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Lỗi lấy pipeline jobs';
      return res.status(500).json({ message });
    }
  }

  // GET /api/gitlab/:projectId/changed-files?mr_iid=123 | ?commit_sha=abc123
  async getChangedFiles(req: Request, res: Response): Promise<Response> {
    try {
      const projectId = Number(req.params.projectId);
      const mrIid = typeof req.query.mr_iid === 'string' ? req.query.mr_iid : undefined;
      const commitSha = typeof req.query.commit_sha === 'string' ? req.query.commit_sha : undefined;

      if (!mrIid && !commitSha) {
        return res.status(400).json({ message: 'mr_iid hoặc commit_sha là bắt buộc' });
      }

      const data = await gitlabService.getChangedFiles(projectId, { mrIid, commitSha });
      return res.status(200).json(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Lỗi lấy changed files';
      const normalized = String(message).toLowerCase();

      if (normalized.includes('api error (404)')) {
        return res.status(404).json({ message: 'Merge request/commit not found on GitLab.' });
      }

      if (normalized.includes('api error (401)') || normalized.includes('api error (403)')) {
        return res.status(403).json({ message: 'GitLab token does not have permission to read changes.' });
      }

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
      const formatted = data.map((v) => {
        const location = extractLocationFromFingerprint(v.fingerprint);
        const fullText = `${v.title ?? ''} ${v.description ?? ''}`;
        const issueType = detectIssueType(fullText);

        return {
          ...v,
          short_title: shortText(v.title, 110),
          issue_type: issueType,
          severity_label: v.severity,
          status_label: v.status,
          scanner_label: v.scanner ?? VulnerabilityScanner.SAST,
          location,
          risk_summary: getRiskSummary(issueType),
          fix_hint: getFixHint(issueType),
        };
      });

      return res.status(200).json(formatted);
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

    // Luôn đồng bộ project events để activity feed cập nhật realtime.
    // Không làm fail webhook nếu events API trả chậm hoặc chưa kịp phản ánh dữ liệu mới.
    try {
      const eventsSaved = await gitlabService.syncProjectEvents(projectId, { perPage: 100, page: 1 });
      result.project_events_synced = eventsSaved;
    } catch (eventsError) {
      const message = eventsError instanceof Error ? eventsError.message : 'Failed to sync project events';
      result.project_events_warning = message;
      console.warn('[gitlab-webhook] project events sync warning:', { projectId, eventType, message });
    }

    emitProjectActivityChanged({
      type: 'changed',
      team_id: 0,
      project_id: projectId,
      source: 'gitlab-activity',
      occurred_at: new Date().toISOString(),
      data: {
        event: eventType,
        project_events_synced: result.project_events_synced ?? 0,
      },
    });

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

// POST /api/gitlab/sync/:projectId/issues
async syncIssues(req: Request, res: Response): Promise<Response> {
  try {
    const saved = await gitlabService.syncIssues(Number(req.params.projectId));
    return res.status(200).json({ message: `Đã sync ${saved} issues mới`, count: saved });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Lỗi sync issues';
    return res.status(500).json({ message });
  }
}

// GET /api/gitlab/:projectId/issues
async getIssues(req: Request, res: Response): Promise<Response> {
  try {
    const data = await gitlabService.getIssues(Number(req.params.projectId));
    return res.status(200).json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Lỗi lấy issues';
    return res.status(500).json({ message });
  }
}

// GET /api/gitlab/:projectId/issues/:issueId
async getIssue(req: Request, res: Response): Promise<Response> {
  try {
    const data = await gitlabService.getIssueById(Number(req.params.projectId), Number(req.params.issueId));
    if (!data) {
      return res.status(404).json({ message: 'Không tìm thấy issue' });
    }
    return res.status(200).json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Lỗi lấy issue';
    return res.status(500).json({ message });
  }
}

// POST /api/gitlab/:projectId/issues
async createIssue(req: Request, res: Response): Promise<Response> {
  try {
    const { title, description, labels, assignee_id, task_id, due_date } = req.body;
    console.log('[createIssue] Request body:', { title, description, labels, assignee_id, task_id, due_date });
    
    if (!title) {
      return res.status(400).json({ message: 'Title là bắt buộc' });
    }
    
    const projectId = Number(req.params.projectId);
    console.log('[createIssue] Creating issue for project:', projectId);
    
    const parsedDueDate = due_date ? new Date(due_date) : null;
    
    const issue = await gitlabService.createGitlabIssue(
      projectId,
      title,
      description,
      labels,
      assignee_id ?? null,
      task_id ?? null,
      parsedDueDate
    );
    
    console.log('[createIssue] Successfully created issue:', issue);
    return res.status(201).json(issue);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Lỗi tạo issue';
    console.error('[createIssue] Error:', message, error);
    return res.status(500).json({ message, debug: String(error) });
  }
}

// PUT /api/gitlab/:projectId/issues/:issueId
async updateIssue(req: Request, res: Response): Promise<Response> {
  try {
    const { title, description, labels, assignee_id } = req.body;
    const issue = await gitlabService.updateGitlabIssue(
      Number(req.params.projectId),
      Number(req.params.issueId),
      { title, description, labels, assignee_id }
    );
    return res.status(200).json(issue);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Lỗi cập nhật issue';
    return res.status(500).json({ message });
  }
}

// POST /api/gitlab/:projectId/issues/:issueId/close
async closeIssue(req: Request, res: Response): Promise<Response> {
  try {
    const issue = await gitlabService.closeGitlabIssue(
      Number(req.params.projectId),
      Number(req.params.issueId)
    );
    return res.status(200).json(issue);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Lỗi đóng issue';
    return res.status(500).json({ message });
  }
}

// POST /api/gitlab/:projectId/issues/:issueId/reopen
async reopenIssue(req: Request, res: Response): Promise<Response> {
  try {
    const issue = await gitlabService.reopenGitlabIssue(
      Number(req.params.projectId),
      Number(req.params.issueId)
    );
    return res.status(200).json(issue);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Lỗi mở lại issue';
    return res.status(500).json({ message });
  }
}

// DELETE /api/gitlab/:projectId/issues/:issueId
async deleteIssue(req: Request, res: Response): Promise<Response> {
  try {
    const deleted = await gitlabService.deleteGitlabIssue(
      Number(req.params.projectId),
      Number(req.params.issueId)
    );
    return res.status(200).json({ message: 'Đã xóa issue', data: deleted });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Lỗi xóa issue';
    return res.status(500).json({ message });
  }
}

// POST /api/gitlab/sync-issues-mock/:projectId - Tạo sample issues cho testing
async syncIssuesMock(req: Request, res: Response): Promise<Response> {
  try {
    const projectId = Number(req.params.projectId);
    const saved = await this.createMockIssues(projectId);
    return res.status(200).json({
      message: `Created ${saved} mock issues for testing`,
      count: saved,
      note: 'Sample data - for testing only',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Lỗi tạo mock issues';
    return res.status(500).json({ message });
  }
}

// Helper: Tạo sample issues cho testing
private async createMockIssues(projectId: number): Promise<number> {
  try {
    // Kiểm tra project tồn tại
    const projectRepo = AppDataSource.getRepository(Project);
    const project = await projectRepo.findOneBy({ id: projectId });
    if (!project) {
      console.warn(`Project ${projectId} không tồn tại, skip tạo mock issues`);
      return 0;
    }

    const configRepo = AppDataSource.getRepository(GitlabConfig);
    let config = await configRepo.findOne({ where: { project_id: projectId } });

    // Nếu không có config, tạo tạm thời cho testing
    if (!config) {
      // Lấy config đầu tiên (hoặc config ID=1 nếu có)
      config = await configRepo.findOne({ where: { id: 1 } });
      
      // Nếu không có config nào, tạo một config tạm thời
      if (!config) {
        config = configRepo.create({
          project_id: projectId,
          gitlab_repo_url: 'https://gitlab.com/demo',
          access_token: 'demo_token',
          repo_id: '1',
        });
        config = await configRepo.save(config);
      }
    }

    const mockIssuesData = [
      {
        title: '[DEMO] Fix login form validation',
        description: 'Email validation is too strict. Allow+ symbols in emails.',
        status: 'OPENED' as const,
        priority: 'HIGH' as const,
        labels: ['bug', 'high', 'authentication'],
      },
      {
        title: '[DEMO] Add dark mode support',
        description: 'Implement dark theme toggle in settings. Should persist in localStorage.',
        status: 'OPENED' as const,
        priority: 'MEDIUM' as const,
        labels: ['feature', 'ui', 'enhancement'],
      },
      {
        title: '[DEMO] Performance: Optimize dashboard query',
        description: 'Dashboard takes 5s to load. Need to add indexes on user_id and project_id.',
        status: 'OPENED' as const,
        priority: 'CRITICAL' as const,
        labels: ['performance', 'database', 'urgent'],
      },
      {
        title: '[DEMO] Update dependencies',
        description: 'Update React to 19.0, Vue to 4.0. Fix security vulnerabilities.',
        status: 'CLOSED' as const,
        priority: 'MEDIUM' as const,
        labels: ['maintenance', 'dependencies'],
      },
      {
        title: '[DEMO] Add export to CSV feature',
        description: 'Export tasks list to CSV format for reporting.',
        status: 'OPENED' as const,
        priority: 'LOW' as const,
        labels: ['feature', 'export'],
      },
      {
        title: '[DEMO] Fix mobile responsive layout',
        description: 'Sidebar breaks on screens < 768px. Need media query fixes.',
        status: 'OPENED' as const,
        priority: 'HIGH' as const,
        labels: ['bug', 'mobile', 'ui'],
      },
      {
        title: '[DEMO] Document API endpoints',
        description: 'Create OpenAPI/Swagger documentation for all REST endpoints.',
        status: 'REOPENED' as const,
        priority: 'LOW' as const,
        labels: ['documentation', 'api'],
      },
      {
        title: '[DEMO] Implement rate limiting',
        description: 'Add API rate limiting to prevent abuse. 100 req/min per user.',
        status: 'CLOSED' as const,
        priority: 'HIGH' as const,
        labels: ['security', 'backend'],
      },
    ];

    const issueRepo = AppDataSource.getRepository(GitlabIssue);
    let saved = 0;

    const statusMap: Record<string, any> = {
      OPENED: 'OPENED',
      CLOSED: 'CLOSED',
      REOPENED: 'REOPENED',
    };

    const priorityMap: Record<string, any> = {
      CRITICAL: 'CRITICAL',
      HIGH: 'HIGH',
      MEDIUM: 'MEDIUM',
      LOW: 'LOW',
    };

    for (let i = 0; i < mockIssuesData.length; i++) {
      const item = mockIssuesData[i];
      const fingerprint = `mock_issue_${projectId}_${item.title}`;

      const exists = await issueRepo.findOne({
        where: { gitlab_config_id: config.id, title: item.title },
      });

      if (!exists) {
        const newIssue = issueRepo.create({
          gitlab_config_id: config.id,
          gitlab_issue_id: 100 + i, // Mock IID
          title: item.title,
          description: item.description,
          status: statusMap[item.status] || 'OPENED',
          priority: priorityMap[item.priority] || 'MEDIUM',
          labels: item.labels,
          gitlab_web_url: `https://gitlab.com/demo/issues/${100 + i}`,
          closed_at: item.status === 'CLOSED' ? new Date() : null,
        } as any);

        await issueRepo.save(newIssue);
        saved++;
      }
    }

    return saved;
  } catch (error) {
    console.error('Error creating mock issues:', error);
    throw error;
  }
}}

