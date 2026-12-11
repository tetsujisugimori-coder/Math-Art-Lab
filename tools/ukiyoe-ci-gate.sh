#!/usr/bin/env bash
set -euo pipefail

[[ "$EXPECTED_HEAD" =~ ^[0-9a-f]{40}$ && "$EXPECTED_TREE" =~ ^[0-9a-f]{40}$ ]]
actual_head="$(git rev-parse HEAD)"
actual_tree="$(git rev-parse 'HEAD^{tree}')"
printf 'actual_head=%s actual_tree=%s expected_head=%s expected_tree=%s\n' \
  "$actual_head" "$actual_tree" "$EXPECTED_HEAD" "$EXPECTED_TREE"
[[ "$actual_head" == "$EXPECTED_HEAD" && "$actual_tree" == "$EXPECTED_TREE" && "$GITHUB_SHA" == "$EXPECTED_HEAD" ]]
printf 'run=%s attempt=%s job=%s\n' "$GITHUB_RUN_ID" "$GITHUB_RUN_ATTEMPT" "$GITHUB_JOB"

# GITHUB_JOB is the workflow job key. This runner-side lookup also records the numeric job ID.
job_id="$(gh api --paginate "/repos/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID/attempts/$GITHUB_RUN_ATTEMPT/jobs?per_page=100" \
  --jq '.jobs[] | select(.name == "Ukiyo-e validation") | .id')"
[[ "$job_id" =~ ^[0-9]+$ ]]
printf 'job_id=%s\n' "$job_id"

if [[ "$GITHUB_RUN_ATTEMPT" == 1 ]]; then
  prior="$(gh api --paginate "/repos/$GITHUB_REPOSITORY/actions/workflows/ukiyoe-motion.yml/runs?event=workflow_dispatch&head_sha=$EXPECTED_HEAD&per_page=100" \
    --jq ".workflow_runs[] | select(.id != $GITHUB_RUN_ID and .status == \"completed\" and .display_title == \"Ukiyo-e validation $EXPECTED_HEAD $EXPECTED_TREE\" and (.conclusion == \"success\" or .conclusion == \"failure\" or .conclusion == \"timed_out\")) | .id")"
  if [[ -n "$prior" ]]; then
    printf 'Duplicate completed dispatch, use failed jobs rerun of the existing run if approved. Prior run IDs: %s\n' "$prior" >&2
    exit 73
  fi
fi
