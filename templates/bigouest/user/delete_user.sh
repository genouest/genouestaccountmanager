#!/bin/bash

echo "Start delete_user.sh in $0 ..."

# Allowed to fail as it may already have been deleted
#set -e

set -a
. '{{ CONFIG.custom_config.credential_path }}'
set +a


ldapmodify -H ldap://{{ CONFIG.ldap.host }} -cx -w "$LDAP_ADMIN_PASSWORD" -D {{ CONFIG.ldap.admin_cn }},{{ CONFIG.ldap.admin_dn }} -f "{{ CONFIG.general.script_dir }}/{{ user.uid }}.{{ fid }}.ldif"

ldapdelete -H ldap://{{ CONFIG.ldap.host }} -cx -w "$LDAP_ADMIN_PASSWORD" -D {{ CONFIG.ldap.admin_cn }},{{ CONFIG.ldap.admin_dn  }} "uid={{ user.uid }},ou=people,{{ CONFIG.ldap.dn }}"

# Slurm: delete the user and all its associations (does nothing if there is none)
{{ CONFIG.custom_config.slurm.script_path }} remove-user --user '{{ user.uid }}'

# The home may be a symlink to the old home (see modify_user.sh): remove the real data too
real=""
if [ -L "{{ user.home }}" ]
then
    real="$(readlink -f "{{ user.home }}")"
    rm -f "{{ user.home }}"
    if [ -n "$real" ] && [ -d "$real" ]
    then
        rm -rf "$real"
    fi
elif [ -d "{{ user.home }}" ]
then
    rm -rf "{{ user.home }}"
fi

# Warning: issue with old genouest user, that have a scratch not linked to a project

{% include "user/remove_scratch_quota.sh" %}

{% include "user/delete_extra_dirs.sh" %}

# Delete the parent dir only if it is a group dir (not the home root) and empty
homeroot="$(echo "{{ CONFIG.general.home }}" | sed -e 's:/*$::')"
userhome="{{ user.home }}"
groupdir="$(dirname "${real:-$userhome}")"
if [ "$groupdir" != "$homeroot" ]
then
    find "$groupdir" -maxdepth 0 -empty -exec rmdir {} \;
fi

echo "End delete_user.sh in $0 ..."
