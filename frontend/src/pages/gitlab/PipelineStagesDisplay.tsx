import { useEffect, useState } from 'react';
import { gitlabService } from '../../services/gitlab.service';

interface PipelineStagesDisplayProps {
  projectId: number;
  pipelineGitlabId: number;
}

const getStageStatusColor = (status: string) => {
  if (status === 'success' || status === 'passed') return 'bi-check-circle-fill text-success';
  if (status === 'failed') return 'bi-x-circle-fill text-danger';
  if (status === 'running') return 'bi-arrow-repeat stage-spin text-primary';
  if (status === 'pending') return 'bi-clock text-warning';
  if (status === 'canceled' || status === 'skipped') return 'bi-dash-circle text-secondary';
  return 'bi-circle text-muted';
};

export function PipelineStagesDisplay({ projectId, pipelineGitlabId }: PipelineStagesDisplayProps) {
  const [stages, setStages] = useState<{name: string, status: string}[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!projectId || !pipelineGitlabId) return;

    let mounted = true;
    setLoading(true);

    gitlabService.getPipelineJobs(projectId, pipelineGitlabId)
      .then(jobs => {
        if (!mounted) return;
        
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

        setStages(pipelineStages);
      })
      .catch(err => {
        console.error('Failed to load jobs for pipeline', pipelineGitlabId, err);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [projectId, pipelineGitlabId]);

  if (loading) {
    return <div className="gl-stages"><i className="bi bi-arrow-repeat stage-spin text-muted" /></div>;
  }

  if (stages.length === 0) {
    return <div className="gl-stages"><i className="bi bi-dash text-muted" title="No stages" /></div>;
  }

  // Chia nhỏ mảng stages thành các nhóm, mỗi nhóm tối đa 4 stages để hiển thị trên 1 dòng
  const chunkedStages = [];
  for (let i = 0; i < stages.length; i += 4) {
    chunkedStages.push(stages.slice(i, i + 4));
  }

  return (
    <div className="gl-stages" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      {chunkedStages.map((chunk, chunkIdx) => (
        <div key={chunkIdx} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          {chunk.map((stage, idx) => {
            const isLastInChunk = idx === chunk.length - 1;
            return (
              <div key={idx} style={{ display: 'flex', alignItems: 'center' }}>       
                <i className={`bi ${getStageStatusColor(stage.status)}`} title={`${stage.name}: ${stage.status}`} style={{ fontSize: '14px' }} />
                {!isLastInChunk && <div style={{ width: '8px', height: '2px', backgroundColor: '#e1e4e8', margin: '0 2px' }} />}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

