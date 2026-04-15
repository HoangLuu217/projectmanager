import { useEffect, useState, useRef } from 'react';
import { gitlabService } from '../../services/gitlab.service';

interface PipelineStagesDisplayProps {
  projectId: number;
  pipelineGitlabId: number;
  pipelineStatus?: string;
}

const getStageStatusColor = (status: string) => {
  if (status === 'success' || status === 'passed') return 'bi-check-circle-fill text-success';
  if (status === 'failed') return 'bi-x-circle-fill text-danger';
  if (status === 'running') return 'bi-arrow-repeat stage-spin text-primary';   
  if (status === 'pending') return 'bi-clock text-warning';
  if (status === 'canceled' || status === 'skipped') return 'bi-dash-circle text-secondary';
  return 'bi-circle text-muted';
};

// Global cache outside the component to prevent reloading on tab changes
const stagesCache: Record<string, {name: string, status: string}[]> = {};
const pendingRequests: Record<string, Promise<any>> = {};

export function PipelineStagesDisplay({ projectId, pipelineGitlabId, pipelineStatus }: PipelineStagesDisplayProps) {
  const cacheKey = `${projectId}-${pipelineGitlabId}`;
  const [stages, setStages] = useState<{name: string, status: string}[]>(() => stagesCache[cacheKey] || []);
  const [loading, setLoading] = useState(() => !stagesCache[cacheKey]);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!projectId || !pipelineGitlabId) return;

    const cachedStages = stagesCache[cacheKey];
    const hasInProgressStage = Boolean(
      cachedStages?.some((stage) => {
        const status = String(stage.status || '').toLowerCase();
        return status === 'running' || status === 'pending' || status === 'created';
      }),
    );
    const normalizedPipelineStatus = String(pipelineStatus || '').toUpperCase();
    const pipelineFinished = normalizedPipelineStatus === 'SUCCESS' || normalizedPipelineStatus === 'FAILED';

    if (cachedStages && !(pipelineFinished && hasInProgressStage)) {
      // Reuse cache unless pipeline is done but cache still shows running/pending stages.
      return;
    }

    let mounted = true;

    const loadData = () => {
      // Prevent duplicate parallel requests by caching the promise.
      if (!pendingRequests[cacheKey]) {
        pendingRequests[cacheKey] = gitlabService.getPipelineJobs(projectId, pipelineGitlabId)
          .then(jobs => {
            const stageMap = new Map<string, string>();
            const stageOrder: string[] = [];

            const sortedJobs = [...jobs].sort((a, b) => a.id - b.id);

            sortedJobs.forEach(job => {
              if (!stageOrder.includes(job.stage)) {
                stageOrder.push(job.stage);
              }

              const currentStageStatus = stageMap.get(job.stage);
              if (currentStageStatus === 'failed') return;
              if (currentStageStatus === 'running' && job.status !== 'failed') return;

              stageMap.set(job.stage, job.status);
            });

            const pipelineStages = stageOrder.map(stageName => ({
              name: stageName,
              status: stageMap.get(stageName) || 'unknown'
            }));

            stagesCache[cacheKey] = pipelineStages;
            return pipelineStages;
          })
          .catch(err => {
            console.error('Failed to load jobs for pipeline', pipelineGitlabId, err);
            return [];
          });
      }

      pendingRequests[cacheKey].then(pipelineStages => {
        if (mounted) {
          setStages(pipelineStages);
          setLoading(false);
        }
        delete pendingRequests[cacheKey];
      });
    };

    // Lazy load when the stages display comes into view
    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        loadData();
        observer.disconnect();
      }
    }, { rootMargin: '100px' });

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => {
      mounted = false;
      observer.disconnect();
    };
  }, [projectId, pipelineGitlabId, pipelineStatus]);

  if (loading) {
    return (
      <div ref={containerRef} className="gl-stages gl-stages-loading">
        <i className="bi bi-arrow-repeat stage-spin text-muted" />
      </div>
    );
  }

  if (stages.length === 0) {
    return (
      <div className="gl-stages gl-stages-empty">
        <i className="bi bi-dash text-muted" title="No stages" />
      </div>
    );
  }

  return (
    <div className="gl-stages">
      <div className="gl-stage-row">
        {stages.map((stage, idx) => (
          <div key={idx} className="gl-stage-entry">
            <i
              className={`bi ${getStageStatusColor(stage.status)}`}
              title={`${stage.name}: ${stage.status}`}
            />
            {idx < stages.length - 1 && <div className="gl-stage-separator" />}
          </div>
        ))}
      </div>
    </div>
  );
}

