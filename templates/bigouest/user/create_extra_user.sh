#!/bin/bash

echo "Start create_extra_user.sh in $0 ..."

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

{% include "user/add_readme.sh" %}

mkdir -p "{{ user.home }}/.ssh"
chmod 700 "{{ user.home }}"
touch "{{ user.home }}/.ssh/authorized_keys"
echo 'Host *' > "{{ user.home }}/.ssh/config"
echo '  StrictHostKeyChecking no' >> "{{ user.home }}/.ssh/config"
echo '  UserKnownHostsFile=/dev/null' >> "{{ user.home }}/.ssh/config"
chmod 700 "{{ user.home }}/.ssh"
chown -R {{ user.uidnumber }}:{{ user.gidnumber }} "{{ user.home }}"

{% include "user/add_extra_dirs.sh" %}

echo "End create_extra_user.sh in $0 ..."
