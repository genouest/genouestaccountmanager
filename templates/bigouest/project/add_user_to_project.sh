#!/bin/bash

set -x

rc=0
/usr/local/bin/num add-user-to-project {{ user.uid }} {{ project.id }} || rc=$?

{% if not user.is_fake %}
# Slurm: the account of the project is created if it does not exist yet
{{ CONFIG.custom_config.slurm.script_path }} add-user \
    --user '{{ user.uid }}' \
    --account '{{ project.id }}' \
    --create-account \
    --protected '{{ CONFIG.custom_config.slurm.default_account }}' || rc=$?
{% endif %}

# add_user_to_project.sh
exit $rc
