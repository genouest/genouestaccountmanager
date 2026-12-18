#!/bin/bash

echo "Start delete_group.sh in $0 ..."

set -e

set -a
. '{{ CONFIG.custom_config.credential_path }}'
set +a

ldapdelete -H ldap://{{ CONFIG.ldap.host }} -cx -w "$LDAP_ADMIN_PASSWORD" -D {{ CONFIG.ldap.admin_cn }},{{ CONFIG.ldap.admin_dn }} -f "{{ CONFIG.general.script_dir }}/{{ group.name }}.{{ fid }}.ldif"

echo "End delete_group.sh in $0 ..."
