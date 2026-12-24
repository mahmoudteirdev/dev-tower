-- CreateIndex
CREATE INDEX "dt_project_resource_link_resourceId_idx" ON "dt_project_resource_link"("resourceId");

-- CreateIndex
CREATE INDEX "dt_backup_job_projectId_idx" ON "dt_backup_job"("projectId");

-- CreateIndex
CREATE INDEX "dt_backup_job_resourceId_idx" ON "dt_backup_job"("resourceId");

-- CreateIndex
CREATE INDEX "dt_backup_snapshot_jobId_idx" ON "dt_backup_snapshot"("jobId");

-- CreateIndex
CREATE INDEX "dt_backup_snapshot_runId_idx" ON "dt_backup_snapshot"("runId");

-- CreateIndex
CREATE INDEX "dt_cost_item_projectId_idx" ON "dt_cost_item"("projectId");
