#!/bin/bash

echo "Start renew_user.sh in $0 ..."

set  -e

ldapmodify -H ldap://{{ CONFIG.ldap.host }} -cx -w '{{ CONFIG.ldap.admin_password }}' -D {{ CONFIG.ldap.admin_cn }},{{ CONFIG.ldap.admin_dn }} -f "{{ CONFIG.general.script_dir }}/{{ user.uid }}.{{ fid }}.ldif"

if [ -e "{{ user.home }}/.ssh/authorized_keys.expired" ]; then
    mv  "{{ user.home }}/.ssh/authorized_keys.expired" "{{ user.home }}/.ssh/authorized_keys"
fi

# Slurm: submit limit removed
slurm_rc=0
{{ CONFIG.custom_config.slurm.script_path }} resume-user --user '{{ user.uid }}' || slurm_rc=$?

echo "End renew_user.sh in $0 ..."
exit ${slurm_rc:-0}
