import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { Link, Outlet, useLocation, useParams } from 'react-router-dom';
import { projectService, type Project, type ProjectMember, type ProjectMetrics } from '../services/project.service';
import {
  gitlabService,
  type GitlabCommit,
  type GitlabMergeRequest,
  type GitlabPipeline,
  type Vulnerability,
  type VulnerabilityStatus,
} from '../services/gitlab.service';
import type { GitlabOutletContext } from './gitlab/GitlabContext.ts';
import { formatVietnamDateTime } from '../utils/datetime';
import { useAuth } from '../auth/AuthContext';
import { getTokenSubject } from '../auth/authUtils';
import {
  connectTeamRealtimeSocket,
  disconnectTeamRealtimeSocket,
  subscribeProjectRealtime,
} from '../services/team-realtime-socket.service';
import '../styles/GitlabPage.css';

const PERMISSION_CACHE_TTL_MS = 5 * 60 * 1000;
const GITLAB_DATA_STALE_MS = 15 * 60 * 1000;

const getPermissionCacheKey = (projectId: number) => `gitlab:permissions:${projectId}`;
const getGitlabDataCacheKey = (projectId: number) => `gitlab:data:${projectId}`;

type GitlabDataCachePayload = {
  commits: GitlabCommit[];
  mergeRequests: GitlabMergeRequest[];
  pipelines: GitlabPipeline[];
  vulnerabilities: Vulnerability[];
  projectMembers: ProjectMember[];
  projectMetrics: ProjectMetrics | null;
  lastSyncedAt: string | null;
  configMissing: boolean;
  savedAt: number;
};

const readCachedPermissions = (projectId: number): string[] | null => {
  try {
    const raw = sessionStorage.getItem(getPermissionCacheKey(projectId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { permissions: string[]; savedAt: number };
    if (!Array.isArray(parsed.permissions) || typeof parsed.savedAt !== 'number') {
      return null;
    }
    if (Date.now() - parsed.savedAt > PERMISSION_CACHE_TTL_MS) {
      sessionStorage.removeItem(getPermissionCacheKey(projectId));
      return null;
    }
    return parsed.permissions;
  } catch {
    return null;
  }
};

const writeCachedPermissions = (projectId: number, permissions: string[]) => {
  try {
    sessionStorage.setItem(
      getPermissionCacheKey(projectId),
      JSON.stringify({ permissions, savedAt: Date.now() }),
    );
  } catch {
    // ignore cache write failures
  }
};

const clearCachedPermissions = (projectId: number) => {
  try {
    sessionStorage.removeItem(getPermissionCacheKey(projectId));
  } catch {
    // no-op
  }
};

const readCachedGitlabData = (projectId: number): GitlabDataCachePayload | null => {
  try {
    const raw = sessionStorage.getItem(getGitlabDataCacheKey(projectId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GitlabDataCachePayload;
    if (!parsed || typeof parsed.savedAt !== 'number') return null;
    if (Date.now() - parsed.savedAt > GITLAB_DATA_STALE_MS) {
      sessionStorage.removeItem(getGitlabDataCacheKey(projectId));
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

const writeCachedGitlabData = (projectId: number, payload: Omit<GitlabDataCachePayload, 'savedAt'>) => {
  try {
    sessionStorage.setItem(
      getGitlabDataCacheKey(projectId),
      JSON.stringify({
        ...payload,
        savedAt: Date.now(),
      } satisfies GitlabDataCachePayload),
    );
  } catch {
    // ignore cache write failures
  }
};

export default function GitlabPage() {
  const location = useLocation();
  const { projectId: projectIdParam } = useParams();
  const projectId = Number(projectIdParam);

  const [project, setProject] = useState<Project | null>(null);
  const [myPermissions, setMyPermissions] = useState<string[]>([]);
  const [checkingAccess, setCheckingAccess] = useState(true);
  const [accessDeniedMessage, setAccessDeniedMessage] = useState<string | null>(null);

  const [configMissing, setConfigMissing] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [commits, setCommits] = useState<GitlabCommit[]>([]);
  const [mergeRequests, setMergeRequests] = useState<GitlabMergeRequest[]>([]);
  const [pipelines, setPipelines] = useState<GitlabPipeline[]>([]);
  const [vulnerabilities, setVulnerabilities] = useState<Vulnerability[]>([]);
  const [projectMembers, setProjectMembers] = useState<ProjectMember[]>([]);
  const [projectMetrics, setProjectMetrics] = useState<ProjectMetrics | null>(null);

  const skipPermissionChecks = import.meta.env.DEV && import.meta.env.VITE_SKIP_GITLAB_PERMISSION_CHECK !== 'false';
    const effectiveProjectId = projectId;
  const { accessToken } = useAuth();

  useEffect(() => {
    if (!Number.isFinite(effectiveProjectId) || !accessToken) return;

    connectTeamRealtimeSocket(accessToken);
    const unsubscribe = subscribeProjectRealtime(effectiveProjectId, (event) => {
      if (
        event.type === 'changed' &&
        event.source === 'gitlab-activity' &&
        event.data?.phase === 'synced'
      ) {
        void loadGitlabData(effectiveProjectId, false);
      }
    });

    return () => unsubscribe();
  }, [effectiveProjectId, accessToken]);

  const currentUserId = getTokenSubject(accessToken);
  const isProjectCreator = Boolean(project && Number.isFinite(currentUserId) && project.created_by === currentUserId);
  const currentProjectMember = projectMembers.find((member) => member.userId === currentUserId);

  const canSync = skipPermissionChecks || isProjectCreator;
  const canUpdateVulnerability =
    skipPermissionChecks || myPermissions.includes('VIEW_SECURITY') || myPermissions.includes('MANAGE_PERMISSIONS');
  const canReviewVulnerability =
    skipPermissionChecks || Boolean(currentProjectMember && ['OWNER', 'MENTOR'].includes(currentProjectMember.role));
  const canManageVulnerabilityPlanning = skipPermissionChecks || myPermissions.includes('MANAGE_PERMISSIONS');
  const isDataStale = Boolean(lastSyncedAt) && Date.now() - new Date(lastSyncedAt ?? '').getTime() > GITLAB_DATA_STALE_MS;
  const overallScore = projectMetrics?.group_scores.overall_score ?? null;
  const healthLabel = projectMetrics?.health.label ?? 'Khong xac dinh';
  const healthTone = projectMetrics?.health.tone ?? 'warn';

  useEffect(() => {
    void initializePage();
  }, [effectiveProjectId]);

  useEffect(() => {
    if (!error) {
      return;
    }

    toast.error(error);
    setError(null);
  }, [error]);

  const initializePage = async () => {
    if (!Number.isFinite(effectiveProjectId)) {
      setCheckingAccess(false);
      setAccessDeniedMessage('ID du an khong hop le. Vui long kiem tra lai duong dan.');
      return;
    }

    try {
      setCheckingAccess(true);
      setAccessDeniedMessage(null);
      setError(null);

      const cachedPermissions = readCachedPermissions(effectiveProjectId);
      const cachedGitlabData = readCachedGitlabData(effectiveProjectId);

      if (cachedGitlabData) {
        setConfigMissing(cachedGitlabData.configMissing);
        setLastSyncedAt(cachedGitlabData.lastSyncedAt);
        setCommits(cachedGitlabData.commits);
        setMergeRequests(cachedGitlabData.mergeRequests);
        setPipelines(cachedGitlabData.pipelines);
        setVulnerabilities(cachedGitlabData.vulnerabilities);
        setProjectMembers(cachedGitlabData.projectMembers);
        setProjectMetrics(cachedGitlabData.projectMetrics);
      }

      if (cachedPermissions) {
        setMyPermissions(cachedPermissions);
        setCheckingAccess(false);
        const cachedCanSync = skipPermissionChecks;
        if (!cachedGitlabData) {
          void loadGitlabData(effectiveProjectId, cachedCanSync);
        }
      }

      void projectService
        .getProjectById(effectiveProjectId)
        .then((targetProject) => setProject(targetProject ?? null))
        .catch(() => setProject(null));

      if (skipPermissionChecks) {
        setMyPermissions([]);
        setCheckingAccess(false);
        writeCachedPermissions(effectiveProjectId, []);
        if (!cachedGitlabData) {
          void loadGitlabData(effectiveProjectId, true);
        }
        return;
      }

      try {
        const permissions = await projectService.getMyPermissions(effectiveProjectId);
        setMyPermissions(permissions);
        writeCachedPermissions(effectiveProjectId, permissions);
        if (!cachedPermissions && !cachedGitlabData) {
          const permissionCanSync = skipPermissionChecks;
          void loadGitlabData(effectiveProjectId, permissionCanSync);
        }
      } catch {
        setMyPermissions([]);
        clearCachedPermissions(effectiveProjectId);
        setAccessDeniedMessage(
          'Ban khong phai thanh vien cua du an nay, nen khong duoc phep truy cap hoac lay thong tin DevOps/Security.',
        );
      }
    } catch (err: any) {
      const message =
        err?.response?.data?.error || err?.response?.data?.message || 'Khong the kiem tra quyen truy cap du an.';
      setAccessDeniedMessage(`${message} Vui long dang nhap tai khoan dung quyen trong project va thu lai.`);
    } finally {
      setCheckingAccess(false);
    }
  };

  const loadGitlabData = async (targetProjectId: number, allowAutoSync = false) => {
    try {
      setLoadingData(true);
      setConfigMissing(false);
      setError(null);
      let configLastSyncedAt: string | null = null;

      try {
        const config = await gitlabService.getConfig(targetProjectId);
        configLastSyncedAt = config.last_synced_at;
        setLastSyncedAt(configLastSyncedAt);
      } catch (configError: any) {
        if (configError?.response?.status === 404) {
          setConfigMissing(true);
          setLastSyncedAt(null);
          setCommits([]);
          setMergeRequests([]);
          setPipelines([]);
          setVulnerabilities([]);
          setProjectMembers([]);
          setProjectMetrics(null);
          writeCachedGitlabData(targetProjectId, {
            commits: [],
            mergeRequests: [],
            pipelines: [],
            vulnerabilities: [],
            projectMembers: [],
            projectMetrics: null,
            lastSyncedAt: null,
            configMissing: true,
          });
          return;
        }
        throw configError;
      }

      const [commitData, mrData, pipelineData] = await Promise.all([
        gitlabService.getCommits(targetProjectId),
        gitlabService.getMergeRequests(targetProjectId),
        gitlabService.getPipelines(targetProjectId),
      ]);

      let finalCommitData = commitData;
      let finalMrData = mrData;
      let finalPipelineData = pipelineData;

      if (allowAutoSync && commitData.length === 0) {
        await gitlabService.syncAll(targetProjectId);
        const freshConfig = await gitlabService.getConfig(targetProjectId);
        configLastSyncedAt = freshConfig.last_synced_at;
        setLastSyncedAt(configLastSyncedAt);

        const [freshCommitData, freshMrData, freshPipelineData] = await Promise.all([
          gitlabService.getCommits(targetProjectId),
          gitlabService.getMergeRequests(targetProjectId),
          gitlabService.getPipelines(targetProjectId),
        ]);

        finalCommitData = freshCommitData;
        finalMrData = freshMrData;
        finalPipelineData = freshPipelineData;
      }

      setCommits(finalCommitData);
      setMergeRequests(finalMrData);
      setPipelines(finalPipelineData);

      let vulnerabilityData: Vulnerability[] = [];
      try {
        vulnerabilityData = await gitlabService.getVulnerabilities(targetProjectId);
      } catch (vulnerabilityError: any) {
        const status = vulnerabilityError?.response?.status;
        if (status === 403) {
          setError('Ban khong co quyen xem vulnerability (can VIEW_SECURITY).');
        }
      }

      let membersData: ProjectMember[] = [];
      try {
        membersData = await projectService.getProjectMembers(targetProjectId);
      } catch {
        membersData = [];
      }

      let metrics: ProjectMetrics | null = null;
      try {
        metrics = await projectService.getProjectHealth(targetProjectId);
      } catch {
        metrics = null;
      }

      setVulnerabilities(vulnerabilityData);
      setProjectMembers(membersData);
      setProjectMetrics(metrics);
      writeCachedGitlabData(targetProjectId, {
        commits: finalCommitData,
        mergeRequests: finalMrData,
        pipelines: finalPipelineData,
        vulnerabilities: vulnerabilityData,
        projectMembers: membersData,
        projectMetrics: metrics,
        lastSyncedAt: configLastSyncedAt,
        configMissing: false,
      });
    } catch (err: any) {
      const message = err?.response?.data?.message || err?.response?.data?.error || 'Khong the tai du lieu GitLab/Security.';
      setError(message);
    } finally {
      setLoadingData(false);
    }
  };

  const handleSyncAll = async () => {
    if (!Number.isFinite(effectiveProjectId)) return;
    try {
      setSyncing(true);
      const result = await gitlabService.syncAll(effectiveProjectId);
      await loadGitlabData(effectiveProjectId);
      toast.success(result.message || 'Dong bo du lieu GitLab thanh cong.');
    } catch (err: any) {
      const message = err?.response?.data?.message || 'Dong bo du lieu that bai.';
      toast.error(message);
    } finally {
      setSyncing(false);
    }
  };

  const handleRefreshGitlabData = async () => {
    await loadGitlabData(effectiveProjectId, false);
  };

  const handleSyncVulnerabilities = async () => {
    if (!Number.isFinite(effectiveProjectId)) return;
    try {
      setSyncing(true);
      const result = await gitlabService.syncVulnerabilities(effectiveProjectId);
      await loadGitlabData(effectiveProjectId);
      toast.success(result.message || 'Dong bo vulnerabilities thanh cong.');
    } catch (err: any) {
      const message = err?.response?.data?.message || 'Dong bo vulnerabilities that bai.';
      toast.error(message);
    } finally {
      setSyncing(false);
    }
  };

  const handleUpdateVulnerabilityStatus = async (id: number, status: VulnerabilityStatus) => {
    await handleUpdateVulnerability(id, { status });
  };

  const handleUpdateVulnerability = async (
    id: number,
    payload: {
      status?: VulnerabilityStatus;
      assigned_to?: number | null;
      due_date?: string | null;
      fix_evidence_url?: string | null;
      verify_evidence_url?: string | null;
      review_action?: 'reject';
      review_note?: string | null;
    },
  ): Promise<boolean> => {
    const previousItem = vulnerabilities.find((item) => item.id === id);

    if (previousItem) {
      // Optimistic update so UI reflects changes immediately.
      setVulnerabilities((prev) =>
        prev.map((item) => (item.id === id ? { ...item, ...payload } : item)),
      );
    }

    try {
      const updated = await gitlabService.updateVulnerability(id, payload);
      setVulnerabilities((prev) => prev.map((item) => (item.id === id ? { ...item, ...updated } : item)));
      toast.success(`Da cap nhat vulnerability #${id} thanh cong.`);
      return true;
    } catch (err: any) {
      if (previousItem) {
        setVulnerabilities((prev) =>
          prev.map((item) => (item.id === id ? previousItem : item)),
        );
      }

      const message = err?.response?.data?.message || 'Cap nhat vulnerability that bai.';
      toast.error(message);
      // Refresh in background to keep UI responsive instead of blocking action flow.
      void loadGitlabData(effectiveProjectId);
      return false;
    }
  };

  const outletContext: GitlabOutletContext = {
    commits,
    mergeRequests,
    pipelines,
    vulnerabilities,
    projectMembers,
    lastSyncedAt,
    isDataStale,
    canUpdateVulnerability,
    canReviewVulnerability,
    canManageVulnerabilityPlanning,
    canSync,
    syncing,
    loadingData,
    configMissing,
    projectMetrics,
    handleRefreshGitlabData,
    handleSyncAll,
    handleUpdateVulnerabilityStatus,
    handleUpdateVulnerability,
    handleSyncVulnerabilities,
  };

  if (checkingAccess) {
    return (
      <section className="dashboard-section">
        <div className="empty-card">
          <p>Dang kiem tra quyen truy cap vao project...</p>
        </div>
      </section>
    );
  }

  if (accessDeniedMessage) {
    return (
      <section className="dashboard-section">
        <div className="access-denied-card">
          <h2>Khong duoc phep truy cap</h2>
          <p>{accessDeniedMessage}</p>
          <p className="helper-text">Vui long lien he voi Owner/Mentor de duoc them vao project.</p>
        </div>
      </section>
    );
  }

  const showHeader = Boolean(location.pathname.match(/\/projects\/\d+\/gitlab\/(overview|members)$/));
  const currentSection = location.pathname.endsWith('/members') ? 'Members' : 'Overview';

  return (
    <section className={`dashboard-section gitlab-page ${!showHeader ? 'full-page' : ''}`}>
      {showHeader && (
        <div className="section-header gitlab-header">
          <div className="gitlab-header-title-wrap">
            <nav className="gitlab-header-breadcrumb" aria-label="Gitlab breadcrumb">
              <Link to="/projects">Project Hub</Link>
              <span className="gitlab-header-breadcrumb-separator">/</span>
              <Link to={`/projects/${projectIdParam}`}>Projects</Link>
              <span className="gitlab-header-breadcrumb-separator">/</span>
              <Link to={`/projects/${projectIdParam}/gitlab/overview`}>Gitlab</Link>
              <span className="gitlab-header-breadcrumb-separator">/</span>
              <span className="gitlab-header-breadcrumb-current">{currentSection}</span>
            </nav>
          </div>
          <div className="gitlab-header-controls">
            <p className="gitlab-header-score">Overall Victory Score: {overallScore !== null ? `${overallScore}/100` : '-'}</p>
            <p className={`gitlab-header-health tone-${healthTone}`}>Health status: {healthLabel}</p>
            <div className={`gitlab-sync-meta ${isDataStale ? 'is-stale' : ''}`}>
              {lastSyncedAt ? `Last sync ${formatVietnamDateTime(lastSyncedAt)}${isDataStale ? ' � stale' : ''}` : 'Not synced yet'}
            </div>
            {canSync ? (
              <>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void handleRefreshGitlabData()}
                  disabled={loadingData || syncing}
                >
                  Refresh cache
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void handleSyncAll()}
                  disabled={syncing}
                  title="Dong bo toan bo du lieu GitLab"
                >
                  {syncing ? 'Dang sync...' : 'Sync All'}
                </button>
              </>
            ) : null}
          </div>
        </div>
      )}

      {configMissing ? (
        <div className="empty-card">
          <h3>Project chua co GitLab config</h3>
          <p>
            Chua the hien thi commits, merge requests, pipelines va vulnerabilities. Vui long cau hinh GitLab cho project truoc khi test dashboard.
          </p>
        </div>
      ) : (
        <Outlet context={outletContext} />
      )}

      {loadingData ? <div className="helper-text">Dang tai du lieu GitLab...</div> : null}
    </section>
  );
}


