#!/bin/bash

echo "Start add_project.sh in $0 ..."

# QUOTA_USER and QUOTA_PASSWORD are exported for the python script
set -a
. '{{ CONFIG.custom_config.credential_path }}'
set +a

# scratch_default_quota is in bytes
rc=0
{{ CONFIG.custom_config.quota.script_path }} add \
    --url '{{ CONFIG.custom_config.quota.url }}' \
    --projects-root '{{ CONFIG.custom_config.projects.projects_root }}' \
    --scratch-root '{{ CONFIG.custom_config.projects.scratch_root }}' \
    --project-quota-base '{{ CONFIG.custom_config.projects.project_base_path }}' \
    --scratch-quota-base '{{ CONFIG.custom_config.projects.scratch_base_path }}' \
    --id '{{ project.id }}' \
    --path '{{ project.path }}' \
    --owner '{{ project.owner }}' \
    --group '{{ project.group }}' \
    --size '{{ project.size }}' \
    --scratch-bytes '{{ CONFIG.custom_config.projects.scratch_default_quota }}' || rc=$?

# Slurm account of the project (the members are added by add_user_to_project.sh)
{{ CONFIG.custom_config.slurm.script_path }} add-account \
    --account '{{ project.id }}' \
    --protected '{{ CONFIG.custom_config.slurm.default_account }}' || rc=$?

echo "End add_project.sh in $0 (exit code $rc) ..."
exit $rc
