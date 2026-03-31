import {Request,Response } from 'express'
import { AppDataSource } from '../config/database'
import { GitlabConfig } from '../models/gitlab-config.model'
import { Vulnerability, VulnerabilityStatus, VulnerabilitySeverity, VulnerabilityScanner } from '../models/vulnerability.model'
import { ProjectMember, ProjectRole } from '../models/project-member.model'
import { NotificationRefTable, NotificationType } from '../models/notification.model';
import { notificationService } from '../services/notification.service';
import * as gitlabService from '../services/gitlab.service'
import { emitProjectActivityChanged } from '../socket/team-realtime.socket'

function extractLocationFromFingerprint(fingerprint: string | null): { file: string | null; line: number | null } {
  if (!fingerprint) return { file: null, line: null };
  const [file, line] = fingerprint.split(':');
  const normalizedFile =
    typeof file === 'string' && file.trim() !== '' && file !== 'undefined' && file !== 'null'
      ? file
      : null;
  return {
    file: normalizedFile,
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

const vulnerabilityStatusTransitions: Record<VulnerabilityStatus, VulnerabilityStatus[]> = {
  [VulnerabilityStatus.OPEN]: [VulnerabilityStatus.ACKNOWLEDGED, VulnerabilityStatus.IN_PROGRESS],
  [VulnerabilityStatus.ACKNOWLEDGED]: [VulnerabilityStatus.OPEN, VulnerabilityStatus.IN_PROGRESS],
  [VulnerabilityStatus.IN_PROGRESS]: [VulnerabilityStatus.OPEN, VulnerabilityStatus.FIXED],
  [VulnerabilityStatus.FIXED]: [VulnerabilityStatus.IN_PROGRESS, VulnerabilityStatus.VERIFIED],
  [VulnerabilityStatus.VERIFIED]: [VulnerabilityStatus.IN_PROGRESS],
};

function isValidVulnerabilityStatus(value: unknown): value is VulnerabilityStatus {
  return typeof value === 'string' && Object.values(VulnerabilityStatus).includes(value as VulnerabilityStatus);
}

function normalizeEvidenceUrl(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return trimmed;
  } catch {
    return null;
  }
}

function isPrivilegedProjectRole(role: ProjectRole | null): boolean {
  return role === ProjectRole.OWNER || role === ProjectRole.MENTOR;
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

      const deduped = data.filter((v, index, arr) => {
        const fallbackLocation = extractLocationFromFingerprint(v.fingerprint);
        const normalizedFile =
          typeof v.location_file === 'string' &&
          v.location_file.trim() !== '' &&
          v.location_file !== 'undefined' &&
          v.location_file !== 'null'
            ? v.location_file
            : fallbackLocation.file;
        const normalizedLine = v.location_start_line ?? fallbackLocation.line;
        const normalizedTitle = (v.title || '').trim().toLowerCase();
        const extKey = v.external_finding_id ? `ext:${v.external_finding_id}` : null;
        const fallbackKey = `fb:${normalizedTitle}|${normalizedFile || ''}|${normalizedLine || ''}|${v.severity || ''}`;
        const key = extKey || fallbackKey;

        return index === arr.findIndex((item) => {
          const itemFallback = extractLocationFromFingerprint(item.fingerprint);
          const itemFile =
            typeof item.location_file === 'string' &&
            item.location_file.trim() !== '' &&
            item.location_file !== 'undefined' &&
            item.location_file !== 'null'
              ? item.location_file
              : itemFallback.file;
          const itemLine = item.location_start_line ?? itemFallback.line;
          const itemTitle = (item.title || '').trim().toLowerCase();
          const itemExtKey = item.external_finding_id ? `ext:${item.external_finding_id}` : null;
          const itemFallbackKey = `fb:${itemTitle}|${itemFile || ''}|${itemLine || ''}|${item.severity || ''}`;
          return (itemExtKey || itemFallbackKey) === key;
        });
      });

      const formatted = deduped.map((v) => {
        const fallbackLocation = extractLocationFromFingerprint(v.fingerprint);
        const normalizedFile =
          typeof v.location_file === 'string' &&
          v.location_file.trim() !== '' &&
          v.location_file !== 'undefined' &&
          v.location_file !== 'null'
            ? v.location_file
            : fallbackLocation.file;
        const location = {
          file: normalizedFile,
          line: v.location_start_line ?? fallbackLocation.line,
          start_line: v.location_start_line ?? null,
          end_line: v.location_end_line ?? null,
        };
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
          location_file: normalizedFile,
          location_start_line: v.location_start_line,
          location_end_line: v.location_end_line,
          reference_url: v.reference_url,
          cve: v.cve,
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

      const actorUserId = req.user?.sub;
      const actorRole = req.user?.role;
      const { status, assigned_to, due_date, fix_evidence_url, verify_evidence_url } = req.body;

      const nextAssignedTo =
        assigned_to !== undefined
          ? assigned_to === null || assigned_to === ''
            ? null
            : Number(assigned_to)
          : vuln.assigned_to;

      if (assigned_to !== undefined && nextAssignedTo !== null && !Number.isFinite(nextAssignedTo)) {
        return res.status(400).json({ message: 'assigned_to không hợp lệ' });
      }

      if (fix_evidence_url !== undefined && fix_evidence_url !== null && typeof fix_evidence_url !== 'string') {
        return res.status(400).json({ message: 'fix_evidence_url không hợp lệ' });
      }

      if (verify_evidence_url !== undefined && verify_evidence_url !== null && typeof verify_evidence_url !== 'string') {
        return res.status(400).json({ message: 'verify_evidence_url không hợp lệ' });
      }

      const normalizedFixEvidenceUrl =
        fix_evidence_url === undefined
          ? undefined
          : fix_evidence_url === null || String(fix_evidence_url).trim() === ''
            ? null
            : normalizeEvidenceUrl(fix_evidence_url);

      const normalizedVerifyEvidenceUrl =
        verify_evidence_url === undefined
          ? undefined
          : verify_evidence_url === null || String(verify_evidence_url).trim() === ''
            ? null
            : normalizeEvidenceUrl(verify_evidence_url);

      if (fix_evidence_url !== undefined && fix_evidence_url !== null && String(fix_evidence_url).trim() !== '' && !normalizedFixEvidenceUrl) {
        return res.status(400).json({ message: 'fix_evidence_url phải là link http/https hợp lệ' });
      }

      if (
        verify_evidence_url !== undefined &&
        verify_evidence_url !== null &&
        String(verify_evidence_url).trim() !== '' &&
        !normalizedVerifyEvidenceUrl
      ) {
        return res.status(400).json({ message: 'verify_evidence_url phải là link http/https hợp lệ' });
      }

      const isAdmin = String(actorRole || '').toLowerCase() === 'admin';
      let actorProjectRole: ProjectRole | null = null;
      let vulnerabilityProjectId: number | null = null;

      const needsMembershipCheck =
        assigned_to !== undefined || due_date !== undefined || status !== undefined || verify_evidence_url !== undefined;

      if (needsMembershipCheck && actorUserId && !isAdmin) {
        const configRepo = AppDataSource.getRepository(GitlabConfig);
        const memberRepo = AppDataSource.getRepository(ProjectMember);
        const config = await configRepo.findOne({
          where: { id: vuln.gitlab_config_id },
          select: ['project_id'],
        });

        if (config) {
          vulnerabilityProjectId = config.project_id;
          const membership = await memberRepo.findOneBy({
            projectId: config.project_id,
            userId: actorUserId,
          });
          actorProjectRole = membership?.role ?? null;
        }
      }

      if (vulnerabilityProjectId === null) {
        const configRepo = AppDataSource.getRepository(GitlabConfig);
        const config = await configRepo.findOne({
          where: { id: vuln.gitlab_config_id },
          select: ['project_id'],
        });
        vulnerabilityProjectId = config?.project_id ?? null;
      }

      const canManageAssignmentAndDeadline =
        isAdmin || isPrivilegedProjectRole(actorProjectRole);

      const canVerifyVulnerability = isAdmin || isPrivilegedProjectRole(actorProjectRole);

      if ((assigned_to !== undefined || due_date !== undefined) && !canManageAssignmentAndDeadline) {
        return res.status(403).json({ message: 'Chỉ admin/owner/mentor mới có thể gán người xử lý hoặc sửa deadline' });
      }

      if (verify_evidence_url !== undefined && !canVerifyVulnerability) {
        return res.status(403).json({ message: 'Chỉ admin/owner/mentor mới có thể cập nhật bằng chứng xác minh' });
      }

      let nextStatus = vuln.status;
      if (status !== undefined) {
        if (!isValidVulnerabilityStatus(status)) {
          return res.status(400).json({ message: 'status không hợp lệ' });
        }
        nextStatus = status;

        if (nextStatus !== vuln.status) {
          const allowed = vulnerabilityStatusTransitions[vuln.status] ?? [];
          if (!allowed.includes(nextStatus)) {
            return res.status(400).json({ message: `Không thể chuyển trạng thái từ ${vuln.status} sang ${nextStatus}` });
          }
        }
      }

      if (
        (nextStatus === VulnerabilityStatus.ACKNOWLEDGED || nextStatus === VulnerabilityStatus.IN_PROGRESS) &&
        !nextAssignedTo
      ) {
        return res.status(400).json({ message: 'Cần gán người xử lý trước khi ACKNOWLEDGED hoặc IN_PROGRESS' });
      }

      if (
        status === VulnerabilityStatus.ACKNOWLEDGED &&
        nextAssignedTo &&
        actorUserId &&
        !isAdmin &&
        Number(nextAssignedTo) !== actorUserId
      ) {
        return res.status(403).json({ message: 'Chỉ người được giao hoặc admin mới có thể ACKNOWLEDGED' });
      }

      if (vuln.status === VulnerabilityStatus.IN_PROGRESS && nextStatus === VulnerabilityStatus.FIXED) {
        const effectiveFixEvidenceUrl = normalizedFixEvidenceUrl === undefined ? vuln.fix_evidence_url : normalizedFixEvidenceUrl;
        if (!effectiveFixEvidenceUrl) {
          return res.status(400).json({ message: 'Cần cung cấp link MR hoặc bằng chứng fix trước khi chuyển sang FIXED' });
        }
      }

      if (vuln.status === VulnerabilityStatus.FIXED && nextStatus === VulnerabilityStatus.VERIFIED) {
        if (!canVerifyVulnerability) {
          return res.status(403).json({ message: 'Chỉ admin/owner/mentor mới có thể VERIFIED vulnerability' });
        }
        const effectiveVerifyEvidenceUrl =
          normalizedVerifyEvidenceUrl === undefined ? vuln.verify_evidence_url : normalizedVerifyEvidenceUrl;
        if (!effectiveVerifyEvidenceUrl) {
          return res.status(400).json({ message: 'Cần cung cấp link bằng chứng xác minh trước khi chuyển sang VERIFIED' });
        }
      }

      const previousAssignedTo = vuln.assigned_to;
      const previousStatus = vuln.status;

      if (status !== undefined) vuln.status = nextStatus;
      if (assigned_to !== undefined) vuln.assigned_to = nextAssignedTo;
      if (due_date !== undefined) vuln.due_date = due_date || null;
      if (fix_evidence_url !== undefined) vuln.fix_evidence_url = normalizedFixEvidenceUrl ?? null;
      if (verify_evidence_url !== undefined) vuln.verify_evidence_url = normalizedVerifyEvidenceUrl ?? null;

      await repo.save(vuln);

      if (assigned_to !== undefined && vuln.assigned_to && vuln.assigned_to !== previousAssignedTo) {
        try {
          await notificationService.sendAndSaveByUserId({
            userId: vuln.assigned_to,
            type: NotificationType.VULNERABILITY_FOUND,
            title: 'Bạn được giao xử lý vulnerability mới',
            content: `Vulnerability #${vuln.id}: ${vuln.title}`,
            refId: String(vuln.id),
            refTable: NotificationRefTable.VULNERABILITY,
          });
        } catch (notifyError) {
          console.error('Failed to send vulnerability assignment notification:', notifyError);
        }
      }

      if (
        status !== undefined &&
        previousStatus !== vuln.status &&
        (vuln.status === VulnerabilityStatus.FIXED || vuln.status === VulnerabilityStatus.VERIFIED) &&
        vulnerabilityProjectId
      ) {
        try {
          const memberRepo = AppDataSource.getRepository(ProjectMember);
          const ownerMentors = await memberRepo.findBy({
            projectId: vulnerabilityProjectId,
          });

          const recipients = ownerMentors.filter(
            (member) =>
              (member.role === ProjectRole.OWNER || member.role === ProjectRole.MENTOR) &&
              member.userId !== actorUserId,
          );

          const notifyType =
            vuln.status === VulnerabilityStatus.FIXED
              ? NotificationType.MR_REVIEW
              : NotificationType.TASK_COMMENTED;
          const notifyTitle =
            vuln.status === VulnerabilityStatus.FIXED
              ? 'Vulnerability đã được chuyển sang FIXED'
              : 'Vulnerability đã được VERIFIED';

          await Promise.all(
            recipients.map((recipient) =>
              notificationService.sendAndSaveByUserId({
                userId: recipient.userId,
                type: notifyType,
                title: notifyTitle,
                content: `Vulnerability #${vuln.id}: ${vuln.title}`,
                refId: String(vuln.id),
                refTable: NotificationRefTable.VULNERABILITY,
              }),
            ),
          );
        } catch (notifyError) {
          console.error('Failed to send vulnerability fixed/verified notifications:', notifyError);
        }
      }

      if (vuln.due_date && new Date(vuln.due_date).getTime() < Date.now() && vuln.assigned_to) {
        try {
          await notificationService.sendAndSaveByUserId({
            userId: vuln.assigned_to,
            type: NotificationType.VULNERABILITY_OVERDUE,
            title: 'Vulnerability đã quá hạn xử lý',
            content: `Vulnerability #${vuln.id}: ${vuln.title} đã quá hạn (${vuln.due_date}).`,
            refId: String(vuln.id),
            refTable: NotificationRefTable.VULNERABILITY,
          });
        } catch (notifyError) {
          console.error('Failed to send vulnerability overdue notification:', notifyError);
        }
      }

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
    if (error instanceof gitlabService.GitlabSyncError) {
      return res.status(error.statusCode).json({
        message: error.message,
        code: error.code,
      });
    }
    const message = error instanceof Error ? error.message : 'Lỗi sync vulnerabilities';
    return res.status(500).json({ message });
  }
}
}


