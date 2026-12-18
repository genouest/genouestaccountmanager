#!/bin/bash

echo "Start update_project.sh in $0 ..."
# Disabled for now
exit 0

echo "nothing to do for now"

exit 0

# QUOTA_USER and QUOTA_PASSWORD are exported for the python script
set -a
. '{{ CONFIG.custom_config.credential_path }}'
set +a

# Only the hard limit of the project quota is changed (the scratch quota is static)
{{ CONFIG.custom_config.quota.script_path }} update \
    --url '{{ CONFIG.custom_config.quota.url }}' \
    --projects-root '{{ CONFIG.custom_config.projects.projects_root }}' \
    --project-quota-base '{{ CONFIG.custom_config.quota.project_base_path }}' \
    --path '{{ project.path }}' \
    --size '{{ project.size }}'
rc=$?

echo "End update_project.sh in $0 (exit code $rc) ..."
exit $rc
