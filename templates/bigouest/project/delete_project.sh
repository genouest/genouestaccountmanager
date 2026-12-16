#!/bin/bash

echo "Start delete_project.sh in $0 ..."

# QUOTA_USER and QUOTA_PASSWORD are exported for the python script
set -a
. '{{ CONFIG.custom_config.credential_path }}'
set +a

# Quotas are deleted first, then the folders (project and scratch)
rc=0
{{ CONFIG.custom_config.quota.script_path }} delete \
    --url '{{ CONFIG.custom_config.quota.url }}' \
    --projects-root '{{ CONFIG.custom_config.projects.projects_root }}' \
    --scratch-root '{{ CONFIG.custom_config.projects.scratch_root }}' \
    --project-quota-base '{{ CONFIG.custom_config.projects.project_base_path }}' \
    --scratch-quota-base '{{ CONFIG.custom_config.projects.scratch_base_path }}' \
    --id '{{ project.id }}' \
    --path '{{ project.path }}' || rc=$?

# Slurm account of the project, with all its associations
{{ CONFIG.custom_config.slurm.script_path }} delete-account \
    --account '{{ project.id }}' \
    --protected '{{ CONFIG.custom_config.slurm.default_account }}' || rc=$?

echo "End delete_project.sh in $0 (exit code $rc) ..."
exit $rc
