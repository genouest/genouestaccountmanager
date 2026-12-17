#!/bin/bash

set -x

rc=0
# Slurm: only the association with the project account is removed
{{ CONFIG.custom_config.slurm.script_path }} remove-user \
    --user '{{ user.uid }}' \
    --account '{{ project.id }}' \
    --protected '{{ CONFIG.custom_config.slurm.default_account }}' || rc=$?

# remove_user_from_project.sh
exit $rc
