#!/usr/bin/env bash
# Tests for audit-with-retry.sh with a fake audit command that plays a scripted list of results.
# Run: bash .github/scripts/audit-with-retry.test.sh
set -uo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# Each line of $work/plan is "<exit code>|<output>"; each call consumes the next line.
cat >"$work/fake-audit.sh" <<'EOF'
#!/usr/bin/env bash
count=$(( $(cat "$WORK/calls" 2>/dev/null || echo 0) + 1 ))
echo "$count" >"$WORK/calls"
line="$(sed -n "${count}p" "$WORK/plan")"
printf '%s\n' "${line#*|}"
exit "${line%%|*}"
EOF

network='1|Error: ERR_PNPM_AUDIT_BAD_RESPONSE Failed to request the audit endpoint: tcp connect error'
vulnerable='1|2 vulnerabilities found Severity: 1 moderate | 1 high'
clean='0|No known vulnerabilities found'
other='1|Error: ERR_PNPM_AUDIT_ENDPOINT_NOT_EXISTS The audit endpoint does not exist'

failures=0

# check <name> <expected exit> <expected calls> <plan lines...>
check() {
  local name="$1" want_status="$2" want_calls="$3"
  shift 3
  printf '%s\n' "$@" >"$work/plan"
  rm -f "$work/calls"
  WORK="$work" AUDIT_RETRY_DELAY=0 bash "$here/audit-with-retry.sh" bash "$work/fake-audit.sh" >/dev/null 2>&1
  local status=$? calls
  calls="$(cat "$work/calls")"
  if [ "$status" -eq "$want_status" ] && [ "$calls" -eq "$want_calls" ]; then
    echo "ok   $name"
  else
    echo "FAIL $name: exit $status (want $want_status), calls $calls (want $want_calls)"
    failures=$((failures + 1))
  fi
}

check 'clean audit passes on the first try' 0 1 "$clean"
check 'a vulnerability fails at once' 1 1 "$vulnerable" "$clean"
check 'two network errors, then success, passes' 0 3 "$network" "$network" "$clean"
check 'three network errors fail' 1 3 "$network" "$network" "$network" "$clean"
check 'a network error, then a vulnerability, fails' 1 2 "$network" "$vulnerable" "$clean"
check 'an error that is not a network error fails at once' 1 1 "$other" "$clean"

[ "$failures" -eq 0 ] || exit 1
