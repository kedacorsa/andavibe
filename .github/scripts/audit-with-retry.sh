#!/usr/bin/env bash
# Runs the dependency audit and retries it only when the registry could not be reached (D-041).
# A real vulnerability fails at once; so does any error that is not a network error.
# Usage: audit-with-retry.sh <command...>, for example: audit-with-retry.sh pnpm audit --audit-level high
set -uo pipefail

attempts="${AUDIT_ATTEMPTS:-3}"
delay="${AUDIT_RETRY_DELAY:-15}"

# pnpm reports a failed request to the audit endpoint as ERR_PNPM_AUDIT_BAD_RESPONSE.
network_error='ERR_PNPM_AUDIT_BAD_RESPONSE|ECONNRESET|ETIMEDOUT|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|socket hang up'

for ((attempt = 1; attempt <= attempts; attempt++)); do
  output="$("$@" 2>&1)"
  status=$?
  printf '%s\n' "$output"

  if [ "$status" -eq 0 ]; then
    exit 0
  fi
  if grep -q 'vulnerabilities found' <<<"$output"; then
    echo "Audit found vulnerabilities at or above the level; not retrying." >&2
    exit "$status"
  fi
  if ! grep -Eq "$network_error" <<<"$output"; then
    echo "Audit failed with an error that is not a network error; not retrying." >&2
    exit "$status"
  fi
  if [ "$attempt" -lt "$attempts" ]; then
    wait_seconds=$((delay * attempt))
    echo "Audit could not reach the registry (attempt $attempt of $attempts); retrying in ${wait_seconds}s." >&2
    sleep "$wait_seconds"
  fi
done

echo "Audit could not reach the registry after $attempts attempts." >&2
exit "$status"
