# Pipeline Jobs Fix - Summary

**Fixed Date:** April 1, 2026

---

## 🔧 **Changes Made**

### **1. ✅ Fixed `syncPipelines()` - Now saves all pipeline data**

**File:** `backend/src/services/gitlab.service.ts` (Line 826-856)

**What was missing:**
```typescript
// ❌ BEFORE - Only saved partial data
await repo.save({
  gitlab_config_id: config.id,
  status: statusMap[item.status],
  coverage: item.coverage ? parseFloat(item.coverage) : null,
  duration_seconds: item.duration ?? null,
  // Missing: gitlab_pipeline_id, ref, sha, web_url
});

// ✅ AFTER - Now saves complete data
await repo.save({
  gitlab_config_id: config.id,
  gitlab_pipeline_id: String(item.id) ?? null,    // ✅ NEW
  ref: item.ref ?? null,                           // ✅ NEW
  sha: item.sha ?? null,                           // ✅ NEW
  web_url: item.web_url ?? null,                   // ✅ NEW
  status: statusMap[item.status],
  coverage: item.coverage ? parseFloat(item.coverage) : null,
  duration_seconds: item.duration ?? null,
});
```

---

### **2. ✅ Fixed `getPipelineJobs()` - Now uses correct pipeline ID**

**File:** `backend/src/services/gitlab.service.ts` (Line 1432-1465)

**What was wrong:**
```typescript
// ❌ BEFORE - Used DB auto-increment ID (1, 2, 3...)
const { data } = await axios.get(
  `${gitlabApiBaseUrl}/projects/${config.repo_id}/pipelines/${pipelineId}/jobs`,
  // pipelineId = DB ID = 1, but GitLab expects pipeline ID = 2423539746
);

// ✅ AFTER - Fetch pipeline from DB first, use gitlab_pipeline_id
const pipeline = await pipelineRepo.findOne({
  where: { id: pipelineId, gitlab_config_id: config.id }
});

if (!pipeline || !pipeline.gitlab_pipeline_id) {
  throw new Error(`Pipeline ${pipelineId} not found or gitlab_pipeline_id is missing`);
}

const { data } = await axios.get(
  `${gitlabApiBaseUrl}/projects/${config.repo_id}/pipelines/${pipeline.gitlab_pipeline_id}/jobs`,
  // pipeline.gitlab_pipeline_id = 2423539746 (correct GitLab ID)
);
```

---

### **3. ✅ Added `backfillPipelineData()` - Fix old pipelines**

**File:** `backend/src/services/gitlab.service.ts` (Line 872-915)

**Purpose:** Update old pipeline records that were saved before the fix without `gitlab_pipeline_id`

**Endpoint:** `POST /api/gitlab/sync/:projectId/pipelines/backfill`

**How it works:**
1. Fetch all pipelines from GitLab API
2. Find old DB records with `gitlab_pipeline_id = NULL`
3. Match by status + approximate timestamp
4. Update with missing data: `gitlab_pipeline_id`, `ref`, `sha`, `web_url`

---

### **4. ✅ Updated Controller - Added backfill endpoint**

**File:** `backend/src/controllers/gitlab.controller.ts` (Line 257-268)

```typescript
async backfillPipelineData(req: Request, res: Response): Promise<Response> {
  try {
    const updated = await gitlabService.backfillPipelineData(Number(req.params.projectId));
    return res.status(200).json({ 
      message: `Đã cập nhật ${updated} pipelines cũ với gitlab_pipeline_id`,
      count: updated 
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Lỗi backfill pipeline data';
    return res.status(500).json({ message });
  }
}
```

---

### **5. ✅ Updated Routes - Added backfill route**

**File:** `backend/src/routes/gitlab.routes.ts` (Line 54-55)

```typescript
router.post('/sync/:projectId/pipelines', (req, res) => controller.syncPipelines(req, res));
router.post('/sync/:projectId/pipelines/backfill', (req, res) => controller.backfillPipelineData(req, res));  // ✅ NEW
```

---

### **6. ✅ Added TypeORM Import**

**File:** `backend/src/services/gitlab.service.ts` (Line 2)

```typescript
import { MoreThanOrEqual } from 'typeorm';
```

---

## 📊 **Before vs After**

### **Before:**
```
Push code → Pipeline webhook → syncPipelines()
  → GitLab API returns: [{ id: 2423539746, ref: "main", sha: "abc123", status: "success" }]
  → Save to DB: { id: 1, gitlab_pipeline_id: NULL, status: "SUCCESS" }
  → Frontend calls job API with DB ID (1)
  → Backend calls GitLab API with DB ID (1) → ❌ 404 Not Found
  → Result: "No jobs found for this pipeline"
```

### **After:**
```
Push code → Pipeline webhook → syncPipelines()
  → GitLab API returns: [{ id: 2423539746, ref: "main", sha: "abc123", status: "success" }]
  → Save to DB: { id: 1, gitlab_pipeline_id: "2423539746", ref: "main", sha: "abc123", status: "SUCCESS" }
  → Frontend calls job API with DB ID (1)
  → Backend fetch pipeline → get gitlab_pipeline_id "2423539746"
  → Backend calls GitLab API with correct ID (2423539746)
  → GitLab API returns jobs ✅
  → Result: Jobs displayed correctly
```

---

## 🚀 **How to Use the Fix**

### **For New Pipelines:**
Just call the normal sync endpoint:
```bash
POST /api/gitlab/sync/:projectId/pipelines
```

This will automatically save `gitlab_pipeline_id` and all other fields.

### **For Old Pipelines (without gitlab_pipeline_id):**
Call the backfill endpoint:
```bash
POST /api/gitlab/sync/:projectId/pipelines/backfill
```

This will update existing pipelines with missing data.

---

## ✅ **Testing**

Test the fix:
1. Push code to GitLab → Pipeline webhook triggers
2. Check if `gitlab_pipeline_id` is saved in DB:
   ```sql
   SELECT id, gitlab_pipeline_id, ref, sha, status FROM gitlab_pipelines 
   ORDER BY ran_at DESC LIMIT 5;
   ```
3. Click "View Jobs" on pipeline → Should now display jobs correctly ✅

---

## 📝 **Files Modified**

1. ✅ `backend/src/services/gitlab.service.ts`
   - Fixed `syncPipelines()` (Line 826-856)
   - Fixed `getPipelineJobs()` (Line 1432-1465)
   - Added `backfillPipelineData()` (Line 872-915)
   - Added `MoreThanOrEqual` import (Line 2)

2. ✅ `backend/src/controllers/gitlab.controller.ts`
   - Added `backfillPipelineData()` method (Line 257-268)

3. ✅ `backend/src/routes/gitlab.routes.ts`
   - Added backfill route (Line 55)

4. ✅ `backend/src/migrations/1774600000000-BackfillGitlabPipelineIds.ts`
   - Migration file (placeholder for future use)

---

## 💡 **Why This Bug Happened**

Original `syncPipelines()` only saved `status`, `coverage`, and `duration_seconds` because those were the only visible fields in the pipeline list. But to fetch jobs, we need the actual GitLab Pipeline ID, which was stored in the GitLab response but not saved to DB.

The fix ensures:
1. ✅ All pipeline metadata is saved to DB
2. ✅ Jobs endpoint can retrieve the correct GitLab Pipeline ID
3. ✅ Old pipelines can be backfilled with missing data
4. ✅ Future syncs automatically include the missing fields
