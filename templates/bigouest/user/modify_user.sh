#!/bin/bash

echo "Start modify_user.sh in $0 ..."

set -e

set -a
. '{{ CONFIG.custom_config.credential_path }}'
set +a


ldapmodify -H ldap://{{ CONFIG.ldap.host }} -cx -w "$LDAP_ADMIN_PASSWORD" -D {{ CONFIG.ldap.admin_cn }},{{ CONFIG.ldap.admin_dn }} -f "{{ CONFIG.general.script_dir }}/{{ user.uid }}.{{ fid }}.ldif"

{% if user.oldhome %}

# remove last / to secure ln
oh=$(echo "{{ user.oldhome }}" | sed -e s:/$::g)
nh=$(echo "{{ user.home }}" | sed -e s:/$::g)

# Check home path: only link when the old home exists and the new one does not
# This should only occurs for old genouest users, that have a home in '/home/group/bla'
# TODO: improve this

# If home path has changed
if [ "$oh" != "$nh" ]
then
    # If old dir exists, and the new home path does not exists (symlink)
    if [ -d "$oh" ] && [ ! -e "$nh" ]
    then
        # Create link from old home to new home
        ln -s "$oh" "$nh"
    fi
fi

# If the group has changed, chown the hown to it
{% if user.oldgidnumber %}
old_gid_number="{{ user.oldgidnumber }}"
gid_number="{{ user.gidnumber }}"
if [ "$old_gid_number" != "$gid_number" ]
then
    # chown -R does not follow a symlink: use the real home
    chown -R {{ user.uidnumber }}:{{ user.gidnumber }} "$(readlink -f "$nh")"
fi
{% endif %}


{% include "user/move_extra_dirs.sh" %}

{% endif %}

echo "End modify_user.sh in $0 ..."
