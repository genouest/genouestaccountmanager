#!/bin/bash

echo "Start add_user.sh in $0 ..."

set -e

set -a
. '{{ CONFIG.custom_config.credential_path }}'
set +a

ldapadd -H ldap://{{ CONFIG.ldap.host }} -cx -w "$LDAP_ADMIN_PASSWORD" -D {{ CONFIG.ldap.admin_cn }},{{ CONFIG.ldap.admin_dn }} -f "{{ CONFIG.general.script_dir }}/{{ user.uid }}.{{ fid }}.ldif"

if [ -e "{{ CONFIG.general.script_dir }}/group_{{ user.group }}_{{ user.uid }}.{{ fid }}.ldif" ]
then
    ldapmodify -H ldap://{{ CONFIG.ldap.host }} -cx -w "$LDAP_ADMIN_PASSWORD" -D {{ CONFIG.ldap.admin_cn }},{{ CONFIG.ldap.admin_dn }} -f "{{ CONFIG.general.script_dir }}/group_{{ user.group }}_{{ user.uid }}.{{ fid }}.ldif"
fi

# Add user to the bigouest_hpc group
cat >"{{ CONFIG.general.script_dir }}/group_bigouest_hpc_{{ user.uid }}.{{ fid }}.ldif" <<EOL
dn: cn=bigouest_hpc,ou=Groups,{{ CONFIG.ldap.dn }}
changetype: modify
add: memberUid
memberUid: {{ user.uid }}
EOL

ldapmodify -H ldap://{{ CONFIG.ldap.host }} -cx -w "$LDAP_ADMIN_PASSWORD" -D {{ CONFIG.ldap.admin_cn }},{{ CONFIG.ldap.admin_dn }} -f "{{ CONFIG.general.script_dir }}/group_bigouest_hpc_{{ user.uid }}.{{ fid }}.ldif"

mkdir -p "{{ user.home }}/.ssh"
chmod 700 "{{ user.home }}"
touch "{{ user.home }}/.ssh/authorized_keys"
echo 'Host *' > "{{ user.home }}/.ssh/config"
echo '  StrictHostKeyChecking no' >> "{{ user.home }}/.ssh/config"
echo '  UserKnownHostsFile=/dev/null' >> "{{ user.home }}/.ssh/config"
chown -R {{ user.uidnumber }}:{{ user.gidnumber }} "{{ user.home }}"

# Slurm: user in the default account (already created), which is also its default account, with a cpu minutes limit.
# A failure is reported by the exit code but does not skip anything above.
# Only add in bigouest cluster: it is managed by the slurm plugin for genouest, until removal
slurm_rc=0
{{ CONFIG.custom_config.slurm.script_path }} add-user \
    --user '{{ user.uid }}' \
    --account '{{ CONFIG.custom_config.slurm.default_account }}' \
    --default \
    --cpu-minutes '{{ CONFIG.custom_config.slurm.default_cpu_minutes }}' || slurm_rc=$?

echo "End add_user.sh in $0 ..."
exit ${slurm_rc:-0}
