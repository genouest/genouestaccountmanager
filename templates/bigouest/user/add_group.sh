#!/bin/bash

echo "Start add_group.sh in $0 ..."

set -e

set -a
. '{{ CONFIG.custom_config.credential_path }}'
set +a


ldapadd -H ldap://{{ CONFIG.ldap.host }} -cx -w "$LDAP_ADMIN_PASSWORD" -D {{ CONFIG.ldap.admin_cn }},{{ CONFIG.ldap.admin_dn }} -f "{{ CONFIG.general.script_dir }}/{{ group.name }}.{{ fid }}.ldif"


echo "End add_group.sh in $0 ..."
