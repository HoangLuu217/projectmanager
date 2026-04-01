# GitLab Webhook/Hub Flow - Comprehensive Analysis

## Overview
The project implements a complete GitLab integration system that receives webhooks and syncs GitLab data (commits, merge requests, pipelines, issues, vulnerabilities) into the local database. The system uses Express middleware for webhook validation and TypeORM for database persistence.

---

## 1. WEBHOOK RECEPTION & VALIDATION

### Route Definition
**File:** [src/routes/gitlab.routes.ts](src/routes/gitlab.routes.ts#L9-L12)

```
POST /api/gitlab/webhook/:projectId
  ├─ middleware: validateGitlabWebhook
  └─ handler: controller.handleWebhook(req, res)
```

### Middleware: Webhook Validation
**File:** [src/middlewares/webhook.middleware.ts](src/middlewares/webhook.middleware.ts)

**Validation Logic:**
1. Extracts `X-Gitlab-Token` header from incoming request
2. Compares against `GITLAB_WEBHOOK_SECRET` environment variable
3. Returns 400 if token is missing
4. Returns 401 if token doesn't match
5. Proceeds to controller if valid

**Security:** Token-based validation prevents unauthorized webhook triggers

### Webhook Endpoint

**File:** [src/controllers/gitlab.controller.ts](src/controllers/gitlab.controller.ts#L429-L475)

The webhook handler receives events and determines action based on `X-Gitlab-Event` header:

```typescript
handleWebhook(req, res) {
  eventType = req.headers['x-gitlab-event']
  
  switch(eventType) {
    case 'Push Hook' || 'Tag Push Hook':
      → syncCommits(projectId)
    case 'Merge Request Hook':
      → syncMergeRequests(projectId)
    case 'Pipeline Hook':
      → syncPipelines(projectId)
    default:
      → Return 200 (to prevent GitLab retry on unhandled events)
  }
  
  // Always sync project events for activity feed
  → syncProjectEvents(projectId, { perPage: 100, page: 1 })
  
  // Emit real-time activity change via WebSocket
  → emitProjectActivityChanged(...)
}
```

---

## 2. SUPPORTED GitLab EVENTS

### Currently Handled Webhook Events:
1. **Push Hook** - Code commits pushed to repository
2. **Tag Push Hook** - Tag creation/push events
3. **Merge Request Hook** - MR opened/updated/merged
4. **Pipeline Hook** - CI/CD pipeline execution events

### Unhandled Events (Received but Not Processed):
Events like `Release Hook`, `Issue Hook`, `Wiki Hook`, etc. return 200 success without processing (to prevent webhook retry storms)

### Webhook Event Configuration:
The system supports creating webhooks with customizable triggers via:
- `allWebhookEventsPayload` - Complete list of all available event types
- `compatibleWebhookEventsPayload` - Fallback set for older GitLab versions

**Available Triggers:**
```typescript
{
  push_events: true,
  tag_push_events: true,
  issues_events: true,
  confidential_issues_events: true,
  merge_requests_events: true,
  note_events: true,
  job_events: true,
  pipeline_events: true,
  wiki_page_events: true,
  deployment_events: true,
  releases_events: true,
  // ... and more
}
```

---

## 3. DATA SYNC FLOW

### A. COMMITS SYNC

**Route:** `POST /api/gitlab/sync/:projectId/commits` (requires JWT)

**File:** [src/services/gitlab.service.ts](src/services/gitlab.service.ts#L774-L797)

**Process:**
1. Fetch GitLab config (validates token not expired)
2. Call GitLab API: `GET /projects/:repo_id/repository/commits`
3. For each commit:
   - Check if `commit_hash` already exists (de-duplication)
   - If new: Save to `gitlab_commits` table
   - Count: `saved`
4. Return count of new commits

**Stored Data:**
```
Table: gitlab_commits
- commit_hash (unique)
- message
- committed_at
- short_hash, title, author_name, author_email
- web_url
- author_id (FK to users, null if no match)
- task_id (FK to tasks, null if not linked)
- gitlab_config_id (FK)
```

---

### B. MERGE REQUESTS SYNC

**Route:** `POST /api/gitlab/sync/:projectId/merge-requests`

**File:** [src/services/gitlab.service.ts](src/services/gitlab.service.ts#L799-L824)

**Process:**
1. Fetch GitLab config
2. Call GitLab API: `GET /projects/:repo_id/merge_requests`
3. For each MR:
   - Map GitLab status (opened/merged/closed) to enum
   - Save to database (always creates new record)
   - Count: `saved`
4. Return count

**Stored Data:**
```
Table: gitlab_merge_requests
- title
- status (OPEN, MERGED, CLOSED)
- author_id, task_id (nullable FKs)
- created_at, merged_at
- gitlab_config_id
```

**Issue Found:** Merge requests are always created as new (no de-duplication by ID)

---

### C. PIPELINES SYNC

**Route:** `POST /api/gitlab/sync/:projectId/pipelines`

**File:** [src/services/gitlab.service.ts](src/services/gitlab.service.ts#L826-T854)

**Process:**
1. Fetch GitLab config
2. Call GitLab API: `GET /projects/:repo_id/pipelines`
3. For each pipeline:
   - Map status (success/failed/running)
   - Skip if status not recognized
   - Save to database
   - Count: `saved`
4. Return count

**Stored Data:**
```
Table: gitlab_pipelines
- gitlab_pipeline_id (VARCHAR for compatibility)
- ref, sha
- web_url
- status (SUCCESS, FAILED, RUNNING)
- coverage (float, nullable)
- duration_seconds
- ran_at
- gitlab_config_id
```

**Note:** Pipeline ID stored as VARCHAR due to migration `ChangeGitlabPipelineIdToVarchar`

---

### D. PROJECT EVENTS SYNC

**Route:** `POST /api/gitlab/sync/:projectId/events`

**File:** [src/services/gitlab.service.ts](src/services/gitlab.service.ts#L868-L930)

**Process:**
1. Fetch GitLab config
2. Call GitLab API: `GET /projects/:repo_id/events`
3. For each event:
   - Resolve GitLab user ID → local app user ID (via `UserProvider.provider_id`)
   - Check if event already exists (by `gitlab_event_id`)
   - If exists: Update with user_id if missing
   - If new: Create in `project_activities` table
   - Count: `saved`
4. Creates real-time activity feed

**Purpose:** Provides activity timeline of all project actions

---

### E. ISSUES SYNC

**Route:** `POST /api/gitlab/sync/:projectId/issues`

**File:** [src/services/gitlab.service.ts](src/services/gitlab.service.ts#L961-L1015)

**Process:**
1. Check if GitLab config exists (returns 0 if not)
2. Call GitLab API: `GET /projects/:repo_id/issues?state=all&per_page=100`
3. For each issue:
   - Check if exists by `gitlab_issue_id` (iid)
   - If exists: Update title, description, status, labels, etc.
   - If new: Create entry
   - Map priority from labels
   - Count: `saved` (new issues only)
4. Return count

**Stored Data:**
```
Table: gitlab_issues
- gitlab_issue_id (unique per config)
- title, description
- status (OPENED, CLOSED, REOPENED)
- priority (CRITICAL, HIGH, MEDIUM, LOW)
- assignee_id, author_id (nullable FKs)
- task_id (null if not linked)
- labels (simple-array)
- gitlab_web_url
- due_date (timestamp, nullable)
- closed_at
- gitlab_config_id
```

---

### F. VULNERABILITIES SYNC

**Route:** `POST /api/gitlab/sync/:projectId/vulnerabilities`

**File:** [src/services/gitlab.service.ts](src/services/gitlab.service.ts#L1494-L1550)

**Process:**
1. Fetch GitLab config
2. Call GitLab API: `GET /projects/:repo_id/vulnerability_findings?per_page=100`
3. For each vulnerability:
   - Generate fingerprint (id or uuid from GitLab)
   - Map severity (critical/high/medium/low → CRITICAL/HIGH/MEDIUM/LOW)
   - Map scanner type (semgrep=SAST, dependency=DEPENDENCY, etc.)
   - Extract CVE identifier
   - Check if fingerprint exists
   - If exists: Update with new data
   - If new: Create entry with OPEN status
   - Count: `saved`
4. Return count

**Stored Data:**
```
Table: vulnerabilities
- fingerprint (unique per gitlab_config)
- external_finding_id
- title, description
- severity (CRITICAL, HIGH, MEDIUM, LOW)
- status (OPEN, ACKNOWLEDGED, IN_PROGRESS, FIXED, VERIFIED)
- scanner (SAST, DEPENDENCY, CONTAINER, SECRET)
- cve
- location_file, location_start_line, location_end_line
- reference_url
- fix_evidence_url, verify_evidence_url
- assigned_to (nullable FK)
- detected_at, updated_at
- due_date
- gitlab_config_id
```

---

### G. ALTERNATIVE: SAST REPORT PARSING

**Route:** `POST /api/gitlab/sync-report/:projectId` (no JWT required)

**File:** [src/services/gitlab-sast-parser.ts](src/services/gitlab-sast-parser.ts)

**Purpose:** Parse vulnerabilities from `gl-sast-report.json` file uploaded by GitLab

**Process:**
1. Accept JSON report in request body
2. Parse `vulnerabilities` array
3. For each vulnerability:
   - Extract location (file:line:id as fingerprint)
   - Map severity and scanner
   - Extract CVE from multiple possible fields
   - Check/update existing or create new
   - Count: `saved`

---

## 4. DATABASE SCHEMA

### Core Tables

#### `gitlab_configs`
```sql
CREATE TABLE gitlab_configs (
  id INT PRIMARY KEY,
  project_id INT (FK) NOT NULL,
  gitlab_repo_url VARCHAR(500),
  access_token VARCHAR(500),
  token_expires_at TIMESTAMP NULL,
  repo_id VARCHAR(100),
  last_synced_at TIMESTAMP NULL,
  gitlab_webhook_id INT NULL,
  gitlab_webhook_url VARCHAR(1000) NULL,
  updated_at TIMESTAMP
);
```

#### `gitlab_commits`
```sql
CREATE TABLE gitlab_commits (
  id INT PK,
  gitlab_config_id INT (FK),
  commit_hash VARCHAR(100) UNIQUE,
  message TEXT,
  short_hash VARCHAR(20) NULL,
  title VARCHAR(255) NULL,
  author_name VARCHAR(255) NULL,
  author_email VARCHAR(255) NULL,
  web_url VARCHAR(1000) NULL,
  author_id INT (FK) NULL,
  task_id INT (FK) NULL,
  committed_at TIMESTAMP
);
```

#### `gitlab_merge_requests`
```sql
CREATE TABLE gitlab_merge_requests (
  id INT PK,
  gitlab_config_id INT (FK),
  title VARCHAR(500),
  status ENUM('OPEN', 'MERGED', 'CLOSED'),
  author_id INT (FK) NULL,
  task_id INT (FK) NULL,
  created_at TIMESTAMP,
  merged_at TIMESTAMP NULL,
  updated_at TIMESTAMP
);
```

#### `gitlab_pipelines`
```sql
CREATE TABLE gitlab_pipelines (
  id INT PK,
  gitlab_config_id INT (FK),
  gitlab_pipeline_id VARCHAR(32) NULL,
  ref VARCHAR(255) NULL,
  sha VARCHAR(100) NULL,
  web_url VARCHAR(1000) NULL,
  status ENUM('SUCCESS', 'FAILED', 'RUNNING'),
  coverage FLOAT NULL,
  duration_seconds INT NULL,
  ran_at TIMESTAMP
);
```

#### `gitlab_issues`
```sql
CREATE TABLE gitlab_issues (
  id INT PK,
  gitlab_config_id INT (FK),
  gitlab_issue_id INT,
  title VARCHAR(500),
  description TEXT NULL,
  status ENUM('OPENED', 'CLOSED', 'REOPENED'),
  priority ENUM('CRITICAL', 'HIGH', 'MEDIUM', 'LOW'),
  assignee_id INT (FK) NULL,
  author_id INT (FK) NULL,
  task_id INT (FK) NULL,
  labels TEXT (simple-array) NULL,
  gitlab_web_url VARCHAR(500) NULL,
  due_date TIMESTAMP NULL,
  created_at TIMESTAMP,
  updated_at TIMESTAMP,
  closed_at TIMESTAMP NULL
);
```

#### `vulnerabilities`
```sql
CREATE TABLE vulnerabilities (
  id INT PK,
  gitlab_config_id INT (FK),
  fingerprint VARCHAR(255) UNIQUE PER CONFIG,
  external_finding_id VARCHAR(255) NULL,
  title VARCHAR(500),
  description TEXT NULL,
  severity ENUM('CRITICAL', 'HIGH', 'MEDIUM', 'LOW'),
  status ENUM('OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS', 'FIXED', 'VERIFIED'),
  scanner ENUM('SAST', 'DEPENDENCY', 'CONTAINER', 'SECRET') NULL,
  cve VARCHAR(50) NULL,
  location_file VARCHAR(500) NULL,
  location_start_line INT NULL,
  location_end_line INT NULL,
  reference_url VARCHAR(1000) NULL,
  fix_evidence_url VARCHAR(1000) NULL,
  verify_evidence_url VARCHAR(1000) NULL,
  assigned_to INT (FK) NULL,
  due_date DATE NULL,
  detected_at TIMESTAMP,
  updated_at TIMESTAMP
);
```

---

## 5. CONFIGURATION & SETUP

### Environment Variables
```
# GitLab API
GITLAB_BASE_URL=https://gitlab.com
GITLAB_API_BASE_URL=https://gitlab.com/api/v4
GITLAB_CLIENT_ID=xxx
GITLAB_CLIENT_SECRET=xxx
GITLAB_CALLBACK_URL=https://yourapp.com/callback
GITLAB_WEBHOOK_SECRET=your-secret-token

# Webhook Configuration
GITLAB_WEBHOOK_BASE_URL=https://yourapp.com
BACKEND_PUBLIC_URL=https://yourapp.com
BACKEND_URL=http://localhost:3000

# Project Token Configuration
GITLAB_PROJECT_TOKEN_SCOPES=api,read_repository
GITLAB_PROJECT_TOKEN_ACCESS_LEVEL=40
GITLAB_PROJECT_TOKEN_EXPIRES_DAYS=90
```

### Workflow: Setup GitLab Integration

**Route:** `POST /api/gitlab/config/:projectId`
1. Save GitLab repo URL, access token, repo ID to database
2. Store token expiration date for validation

**Route:** `POST /api/gitlab/webhook/:projectId/create`
1. Fetch existing webhooks from GitLab
2. Create webhook if not exists with selected triggers
3. Save webhook ID and URL to database
4. Fallback to compatible triggers if full payload fails

---

## 6. REAL-TIME UPDATES

### WebSocket Integration

After webhook processing, the system emits real-time activity:

```typescript
emitProjectActivityChanged({
  type: 'changed',
  team_id: 0,
  project_id: projectId,
  source: 'gitlab-activity',
  occurred_at: new Date().toISOString(),
  data: {
    event: eventType,
    project_events_synced: count,
  },
});
```

**File:** [src/socket/team-realtime.socket.ts](src/socket/team-realtime.socket.ts)

Clients listening to project activity will receive updates immediately.

---

## 7. IMPLEMENTED FEATURES

### ✅ Completed
- [x] Webhook token validation (X-Gitlab-Token)
- [x] Webhook endpoint for receiving events
- [x] Commit sync from push events
- [x] Merge request sync
- [x] Pipeline status tracking
- [x] Issue/work item tracking with due dates
- [x] Vulnerability scanning (SAST, Dependency, Container, Secret scanners)
- [x] SAST report parsing from gl-sast-report.json
- [x] Project events activity feed
- [x] Token expiration validation
- [x] User mapping between GitLab ↔ Local users
- [x] Multiple webhook event triggers
- [x] Webhook creation/update/delete management
- [x] Manual sync endpoints for each data type
- [x] De-duplication by fingerprint/hash
- [x] Real-time WebSocket notifications
- [x] Database migrations for all tables
- [x] Mock/test endpoints for development
- [x] Vulnerability severity/scanner mapping
- [x] Vulnerability status tracking (OPEN, ACKNOWLEDGED, FIXED, etc.)
- [x] Location tracking in vulnerabilities (file, line numbers)

### ⚠️ Partial Implementation
- [ ] **Pipeline metadata** - Basic fields stored, but missing advanced metrics
  - No build logs storage
  - No detailed job information (only endpoint exists)
  - No coverage trend tracking

- [ ] **Merge request details** - Limited fields stored
  - No diff/changes tracking
  - No reviewer/approval tracking
  - No branch information
  - Always creates new record (no unique constraint by gitlab_mr_id)

- [ ] **Issue linking to tasks** - FK exists but no auto-linking logic
  - Manual assignment required
  - No two-way sync (MR→Issue updates not synced back)

- [ ] **User assignment in vulnerabilities**
  - assigned_to field exists but not populated during sync
  - Manual assignment only

---

## 8. TESTING ENDPOINTS (No Auth Required)

### Development/Testing Routes

1. **Mock Webhook** - Test without GitLab
   ```
   POST /api/gitlab/webhook-mock/:projectId
   → Generates sample vulnerabilities
   ```

2. **Config No Auth** - Setup without JWT
   ```
   POST /api/gitlab/config-no-auth/:projectId
   ```

3. **Sync Mock** - Create sample vulnerabilities
   ```
   POST /api/gitlab/sync-mock/:projectId
   ```

4. **Sync SAST Report** - Parse vulnerability report
   ```
   POST /api/gitlab/sync-report/:projectId
   Body: { gl-sast-report.json content }
   ```

5. **Sync Issues Mock** - Create sample issues
   ```
   POST /api/gitlab/sync-issues-mock/:projectId
   ```

**⚠️ Security Note:** These routes have no authentication and should be removed before production!

---

## 9. KNOWN ISSUES & GAPS

### 🔴 Critical Issues

1. **No unique constraint on merge requests**
   - Every sync creates duplicate MR records
   - Should add unique key by `(gitlab_config_id, gitlab_mr_iid)`

2. **Unhandled webhook events silently succeed**
   - Returns 200 for `Push Hook` that aren't `Push Hook` or `Tag Push Hook`
   - Potential for missed updates if event structure changes

3. **Token expiration only validated at sync time**
   - Not checked at webhook reception
   - Could fail silently after token expires

4. **Test endpoints without authentication exposed**
   - `/config-no-auth/`, `/webhook-mock/`, `/sync-mock/`, etc.
   - Comment says "XÓA SAU KHI PRODUCTION" (delete after production)
   - Security risk if deployed

### 🟡 Missing Features

1. **No vulnerability assignment during sync**
   - assigned_to field never populated from GitLab
   - Must be manual

2. **No two-way sync for issues**
   - Issues created in app not synced back to GitLab
   - Manual integration only
   - Task linking exists but not auto-populated

3. **No retry logic for failed syncs**
   - If GitLab API temporarily fails, no automatic retry
   - Manual trigger required

4. **Limited pipeline data**
   - No job details stored
   - No build logs
   - No artifact tracking

5. **No webhook event filtering by branch/tag**
   - All push events trigger full sync
   - Could be optimized for specific branches

6. **Permission handling**
   - No GitLab member/collaborator sync
   - Project access control not integrated
   - Auto-assignment of issues not based on GitLab roles

7. **No conflict resolution**
   - If same issue exists in both systems, no merge/sync strategy
   - Last write wins

---

## 10. DATABASE MIGRATIONS

**File Location:** `src/migrations/`

Create order (by timestamp):
1. `1773400000000-AddGitlabWebhookColumns.ts` - Add webhook tracking fields
2. `1773400000000-InitializeGitlabIssues.ts` - Create gitlab_issues table
3. `1773400000000-AddLocationToVulnerabilities.ts` - Add location fields
4. `1773600000000-AddAcknowledgedToVulnerabilityStatus.ts` - Add ACKNOWLEDGED status
5. `1773700000000-AddVulnerabilityEvidenceUrls.ts` - Add evidence URL fields
6. `1773800000000-AddGitlabPipelineMetadata.ts` - Add pipeline metadata
7. `1773900000000-ChangeGitlabPipelineIdToVarchar.ts` - Convert pipeline ID to VARCHAR
8. `1774000000000-AddGitlabCommitMetadata.ts` - Add commit metadata fields

---

## 11. API ROUTES SUMMARY

### Configuration (Requires JWT)
- `POST /api/gitlab/config/:projectId` - Save GitLab config
- `GET /api/gitlab/config/:projectId` - Retrieved saved config

### Webhook Management (Requires JWT)
- `GET /api/gitlab/webhook/:projectId` - List all webhooks
- `POST /api/gitlab/webhook/:projectId/create` - Create/ensure webhook
- `PUT /api/gitlab/webhook/:projectId/:hookId` - Update webhook triggers
- `DELETE /api/gitlab/webhook/:projectId/:hookId` - Delete webhook
- `POST /api/gitlab/webhook/:projectId/:hookId/test` - Test webhook

### Webhook Reception (Requires X-Gitlab-Token)
- `POST /api/gitlab/webhook/:projectId` - Receive and process webhook

### Manual Sync (Requires JWT)
- `POST /api/gitlab/sync/:projectId` - Sync all (commits, MRs, pipelines)
- `POST /api/gitlab/sync/:projectId/commits` - Sync commits only
- `POST /api/gitlab/sync/:projectId/merge-requests` - Sync MRs
- `POST /api/gitlab/sync/:projectId/pipelines` - Sync pipelines
- `POST /api/gitlab/sync/:projectId/events` - Sync project events
- `POST /api/gitlab/sync/:projectId/issues` - Sync issues
- `POST /api/gitlab/sync/:projectId/vulnerabilities` - Sync vulnerabilities

### Data Retrieval (Requires JWT)
- `GET /api/gitlab/:projectId/commits` - List commits
- `GET /api/gitlab/:projectId/commits/:sha` - Get commit details
- `GET /api/gitlab/:projectId/merge-requests` - List MRs
- `GET /api/gitlab/:projectId/pipelines` - List pipelines
- `GET /api/gitlab/:projectId/pipelines/:pipelineId/jobs` - Get pipeline jobs
- `GET /api/gitlab/:projectId/changed-files` - Get files changed (by MR or commit)
- `GET /api/gitlab/:projectId/events` - List project events
- `GET /api/gitlab/:projectId/issues` - List issues
- `GET /api/gitlab/:projectId/issues/:issueId` - Get issue details
- `GET /api/gitlab/:projectId/vulnerabilities` - List vulnerabilities

### Issue Management (Requires JWT)
- `POST /api/gitlab/:projectId/issues` - Create issue
- `PUT /api/gitlab/:projectId/issues/:issueId` - Update issue
- `DELETE /api/gitlab/:projectId/issues/:issueId` - Delete issue
- `POST /api/gitlab/:projectId/issues/:issueId/close` - Close issue
- `POST /api/gitlab/:projectId/issues/:issueId/reopen` - Reopen issue

### Vulnerability Management (Requires JWT)
- `GET /api/gitlab/:projectId/vulnerabilities` - List (with filters)
- `PATCH /api/gitlab/vulnerabilities/:id` - Update vulnerability status/assignment

### Testing (No Auth)
- `POST /api/gitlab/webhook-mock/:projectId`
- `POST /api/gitlab/config-no-auth/:projectId`
- `POST /api/gitlab/sync-mock/:projectId`
- `POST /api/gitlab/sync-report/:projectId`
- `POST /api/gitlab/sync-issues-mock/:projectId`

---

## 12. FLOW DIAGRAM

```
[GitLab Repository]
        ↓
   [Webhook Event]
   (Push/MR/Pipeline)
        ↓
POST /api/gitlab/webhook/:projectId
        ↓
validateGitlabWebhook (X-Gitlab-Token)
  ✓ Valid token → Next
  ✗ Invalid → 401
        ↓
handleWebhook(req, res)
        ├─ Extract X-Gitlab-Event header
        ├─ Route by event type:
        │  ├─ Push Hook → syncCommits()
        │  ├─ Merge Request Hook → syncMergeRequests()
        │  └─ Pipeline Hook → syncPipelines()
        │
        ├─ syncProjectEvents() [Always]
        └─ emitProjectActivityChanged() [WebSocket]
        
        ↓
    [Database Save]
    gitlab_commits
    gitlab_merge_requests
    gitlab_pipelines
    project_activities
    
        ↓
[Real-Time Updates via WebSocket]
[Activity Feed UI Updates]
```

---

## 13. SUMMARY

### What's Working
The GitLab webhook integration successfully:
1. ✅ Receives and validates webhook events via token authentication
2. ✅ Routes events to appropriate sync handlers based on event type
3. ✅ Syncs multiple data types: commits, MRs, pipelines, issues, vulnerabilities
4. ✅ Stores data in normalized database schema
5. ✅ De-duplicates by fingerprint/hash to avoid duplicates
6. ✅ Tracks token expiration and validates before use
7. ✅ Provides manual endpoints for on-demand syncing
8. ✅ Updates real-time activity feed via WebSocket
9. ✅ Maps GitLab users to local app users
10. ✅ Parses SAST vulnerability reports

### What Needs Work
1. 🔴 **Merge requests duplicate on every sync** - Add unique constraint
2. 🔴 **Test routes exposed** - Remove before production
3. 🟡 **No automatic issue assignment** - Implement based on labels/assignee
4. 🟡 **Limited pipeline tracking** - Add job details, build logs
5. 🟡 **No retry logic** - Add for failed syncs
6. 🟡 **Token validation only at sync** - Check at webhook reception too

---

## 14. FILES INVOLVED

### Controllers
- [src/controllers/gitlab.controller.ts](src/controllers/gitlab.controller.ts)

### Services
- [src/services/gitlab.service.ts](src/services/gitlab.service.ts)
- [src/services/gitlab-sast-parser.ts](src/services/gitlab-sast-parser.ts)

### Models
- [src/models/gitlab-config.model.ts](src/models/gitlab-config.model.ts)
- [src/models/gitlab-commit.model.ts](src/models/gitlab-commit.model.ts)
- [src/models/gitlab-merge-request.model.ts](src/models/gitlab-merge-request.model.ts)
- [src/models/gitlab-pipeline.model.ts](src/models/gitlab-pipeline.model.ts)
- [src/models/gitlab-issue.model.ts](src/models/gitlab-issue.model.ts)
- [src/models/vulnerability.model.ts](src/models/vulnerability.model.ts)

### Routes
- [src/routes/gitlab.routes.ts](src/routes/gitlab.routes.ts)

### Middleware
- [src/middlewares/webhook.middleware.ts](src/middlewares/webhook.middleware.ts)

### Migrations
- `src/migrations/1773400000000-AddGitlabWebhookColumns.ts`
- `src/migrations/1773400000000-InitializeGitlabIssues.ts`
- And others (see section 10)

### WebSocket
- [src/socket/team-realtime.socket.ts](src/socket/team-realtime.socket.ts)
