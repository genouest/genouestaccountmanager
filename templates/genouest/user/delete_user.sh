#!/bin/bash

echo "Start delete_user.sh in $0 ..."

# Allowed to fail as it may already have been deleted
#set -e

ldapmodify -H ldap://{{ CONFIG.ldap.host }} -cx -w '{{ CONFIG.ldap.admin_password }}' -D {{ CONFIG.ldap.admin_cn }},{{ CONFIG.ldap.admin_dn }} -f "{{ CONFIG.general.script_dir }}/{{ user.uid }}.{{ fid }}.ldif"

ldapdelete -H ldap://{{ CONFIG.ldap.host }} -cx -w '{{ CONFIG.ldap.admin_password }}' -D {{ CONFIG.ldap.admin_cn }},{{ CONFIG.ldap.admin_dn  }} "uid={{ user.uid }},ou=people,{{ CONFIG.ldap.dn }}"

if [ -d "{{ user.home }}" ]
then
    rm -rf "{{ user.home }}"
fi

{% include "user/remove_scratch_quota.sh" %}

{% include "user/delete_extra_dirs.sh" %}

# Delete the parent dir only if it is a group dir (not the home root) and empty
homeroot="$(echo "{{ CONFIG.general.home }}" | sed -e 's:/*$::')"
groupdir="$(dirname "{{ user.home }}")"
if [ "$groupdir" != "$homeroot" ]
then
    find "$groupdir" -maxdepth 0 -empty -exec rmdir {} \;
fi

# delete_user.sh

echo "End delete_user.sh in $0 ..."
