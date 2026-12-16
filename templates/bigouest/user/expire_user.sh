#!/bin/bash

echo "Start expire_user.sh in $0 ..."

set -e

ldapmodify -H ldap://{{ CONFIG.ldap.host }} -cx -w '{{ CONFIG.ldap.admin_password }}' -D {{ CONFIG.ldap.admin_cn }},{{ CONFIG.ldap.admin_dn }} -f "{{ CONFIG.general.script_dir }}/{{ user.uid }}.{{ fid }}.ldif"

if [ -e "{{ user.home }}/.ssh/authorized_keys" ]; then
    mv  "{{ user.home }}/.ssh/authorized_keys" "{{ user.home }}/.ssh/authorized_keys.expired"
fi

# Slurm: no new job can be submitted, memberships are kept
slurm_rc=0
{{ CONFIG.custom_config.slurm.script_path }} suspend-user --user '{{ user.uid }}' || slurm_rc=$?

echo "End expire_user.sh in $0 ..."
exit ${slurm_rc:-0}
