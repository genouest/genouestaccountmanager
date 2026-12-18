#!/bin/bash

echo "Start change_group.sh in $0 ..."

set -e

set -a
. '{{ CONFIG.custom_config.credential_path }}'
set +a

ldapmodify -H ldap://{{ CONFIG.ldap.host }} -cx -w "$LDAP_ADMIN_PASSWORD" -D {{ CONFIG.ldap.admin_cn }},{{ CONFIG.ldap.admin_dn }} -f "{{ CONFIG.general.script_dir }}/{{ user.uid }}.{{ fid }}.ldif"

echo "End change_group.sh in $0 ..."
