import axios from "axios";
import { AppDataSource } from "../config/database";
import { GitlabConfig } from "../models/gitlab-config.model";
import { GitlabCommit } from "../models/gitlab-commit.model";
import { GitlabMergeRequest, MergeRequestStatus } from "../models/gitlab-merge-request.model";
import { GitlabPipeline, PipelineStatus } from "../models/gitlab-pipeline.model";
async function getConfig(projectId: number): Promise<GitlabConfig> {
    const repo = AppDataSource.getRepository(GitlabConfig);
    const config = await repo.findOneBy({ project_id: projectId });
    if (!config)
        throw new Error(`Không tìm thấy GitLab config cho project ${projectId}`);
    return config;
}
export async function syncCommits(project: number): Promise<number> {
    const config = await getConfig(project);
    //gọi gitlab API
    const { data } = await axios.get(
        `https://gitlab.com/api/v4/projects/${config.repo_id}/repository/commits`,
        { headers: { "PRIVATE-TOKEN": config.access_token } }
    );
    //lưu vào database
    const repo = AppDataSource.getRepository(GitlabCommit);
    let saved = 0;
    for (const item of data) {
        // kiểm tra có commit này chưa để tránh trùng
        const exists = await repo.findOneBy({ commit_hash: item.id });
        if (exists) continue;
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
    //get gitlab API
    const { data } = await axios.get(
        `https://gitlab.com/api/v4/projects/${config.repo_id}/merge_requests`,
        { headers: { "PRIVATE-TOKEN": config.access_token } }
    );
    //lưu vào database
    const repo = AppDataSource.getRepository(GitlabMergeRequest);
    let saved = 0;
    for (const item of data) {

        //map status của GitLab sang enum của mình
        const statusMap: Record<string, MergeRequestStatus> = {
            opened: MergeRequestStatus.OPEN,
            merged: MergeRequestStatus.MERGED,
            closed: MergeRequestStatus.CLOSED,
        };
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
    //get gitlab API
    const { data } = await axios.get(
        `https://gitlab.com/api/v4/projects/${config.repo_id}/pipelines`,
        { headers: { "PRIVATE-TOKEN": config.access_token } }
    );
    //lưu vào database
    const repo = AppDataSource.getRepository(GitlabPipeline);
    let saved = 0;
    for (const item of data) {
        // pipelines không có unique ID trong model → bỏ qua check trùng
        //map status của GitLab sang enum của mình
        const statusMap: Record<string, PipelineStatus> = {
            success: PipelineStatus.SUCCESS,
            failed: PipelineStatus.FAILED,
            running: PipelineStatus.RUNNING,
        };
        if (!statusMap[item.status]) 
            continue; // bỏ qua các pipeline có status không quan tâm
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
export async function syncAll(projectId: number){
    const [commits, mrs, pipelines] = await Promise.all([
        syncCommits(projectId),
        syncMergeRequests(projectId),
        syncPipelines(projectId),
    ]);
    //cập nhật thời gian đồng bộ cuối cùng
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
    
