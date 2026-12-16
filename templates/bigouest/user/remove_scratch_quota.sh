echo "Start remove_scratch_quota.sh in $0 ..."

# Source env for credentials
set -a
. '{{ CONFIG.custom_config.credential_path }}'
set +a

curl -Lk '{{ CONFIG.custom_config.quota.url }}' \
--header "Content-Type: application/json" \
--request DELETE \
-u "$QUOTA_USER:$QUOTA_PASSWORD" \
-G \
--data  'type=directory&path={{ CONFIG.custom_config.projects.scratch_base_path }}/{{ user.uid }}'

echo "End remove_scratch_quota.sh in $0 ..."
