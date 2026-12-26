#!/usr/bin/env bash
# Usage: notarize.sh <submission> <staple-target>...
# Sends <submission> (a DMG or a zip) to Apple's notary service once, waits
# for the verdict, then staples each <staple-target>. Apple issues a ticket
# for the submission and for every signed bundle inside it, so a target is
# either the submission itself (a DMG) or a bundle it holds. A zip cannot be
# stapled, so a zip submission lists only the bundles.
#
# Retry rules:
# - Upload: retried only while no submission id came back.
# - Wait: a dropped connection or an expired `wait` waits again on the SAME
#   id, so the submission keeps its place in Apple's queue. Everything stops at the
#   deadline (NOTARY_DEADLINE_SECONDS, default 85 min, inside the 90 min step
#   cap), not after a fixed number of tries.
# - Invalid/Rejected fails at once: it is Apple's answer for these bytes.
# - Staple: retried briefly, because a ticket can lag the Accepted verdict.
#
# Env: APPLE_API_KEY, APPLE_API_ISSUER, optional APPLE_API_KEY_PATH. Test
# knobs: NOTARY_RETRY_BASE_SECONDS (15), NOTARY_RETRY_MAX_SECONDS (120),
# NOTARY_STAPLE_ATTEMPTS (5).
set -euo pipefail

if [ $# -lt 2 ]; then
  echo "usage: $0 <submission> <staple-target>..." >&2
  exit 2
fi
SUBMISSION="$1"
shift
NAME=$(basename "$SUBMISSION")
KEY="${APPLE_API_KEY_PATH:-$HOME/.appstoreconnect/private_keys/AuthKey_${APPLE_API_KEY}.p8}"
DEADLINE=$((SECONDS + ${NOTARY_DEADLINE_SECONDS:-5100}))
BASE="${NOTARY_RETRY_BASE_SECONDS:-15}"
MAX="${NOTARY_RETRY_MAX_SECONDS:-120}"
STAPLE_ATTEMPTS="${NOTARY_STAPLE_ATTEMPTS:-5}"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

notary() {
  xcrun notarytool "$@" --key-id "$APPLE_API_KEY" --key "$KEY" --issuer "$APPLE_API_ISSUER"
}
json_field() { jq -r --arg f "$1" '.[$f] // empty' "$2" 2>/dev/null || true; }
remaining() { echo $((DEADLINE - SECONDS)); }

# Sleeps BASE * 2^(n-1) seconds, capped at MAX and at the time left.
backoff() {
  local delay=$((BASE * (1 << ($1 - 1 < 6 ? $1 - 1 : 6)))) left
  [ "$delay" -gt "$MAX" ] && delay="$MAX"
  left=$(remaining)
  [ "$delay" -gt "$left" ] && delay="$left"
  [ "$delay" -gt 0 ] && sleep "$delay"
  return 0
}

ID=""
attempt=0
while [ -z "$ID" ]; do
  attempt=$((attempt + 1))
  echo "=== Upload attempt $attempt ==="
  notary submit "$SUBMISSION" --output-format json > "$WORK/submit.json" \
    || echo "notarytool submit exited $?"
  cat "$WORK/submit.json"; echo
  ID=$(json_field id "$WORK/submit.json")
  if [ -z "$ID" ]; then
    if [ "$(remaining)" -le 0 ]; then
      echo "::error::Could not upload $NAME to Apple's notary service before the deadline"
      exit 1
    fi
    backoff "$attempt"
  fi
done

STATUS=""
attempt=0
while :; do
  attempt=$((attempt + 1))
  LEFT=$(remaining)
  if [ "$LEFT" -le 0 ]; then
    echo "::error::No notarization verdict for submission $ID before the deadline (last status: ${STATUS:-none}). Apple may still accept it: notarytool info $ID"
    exit 1
  fi
  echo "=== Waiting on submission $ID (attempt $attempt, ${LEFT}s left) ==="
  notary wait "$ID" --timeout "$LEFT" --output-format json > "$WORK/wait.json" \
    || echo "notarytool wait exited $?"
  cat "$WORK/wait.json"; echo
  STATUS=$(json_field status "$WORK/wait.json")
  case "$STATUS" in
    Accepted) break ;;
    Invalid | Rejected)
      notary log "$ID" || echo "::warning::could not fetch the notary log for $ID"
      echo "::error::Apple returned $STATUS for $NAME; the notary log above names the offending files"
      exit 1
      ;;
  esac
  backoff "$attempt"
done

# Staple retries do NOT share the deadline, so a verdict that lands just
# before it still gets every retry. They wait a flat BASE between tries:
# ticket lag is seconds, and 2 targets x 4 waits x 15 s = 2 min stays inside
# the 5 min between the deadline and the step cap.
staple() {
  local n=0
  while [ "$n" -lt "$STAPLE_ATTEMPTS" ]; do
    n=$((n + 1))
    if xcrun stapler staple "$1"; then
      return 0
    fi
    echo "No ticket for $1 yet (attempt $n/$STAPLE_ATTEMPTS)"
    [ "$n" -lt "$STAPLE_ATTEMPTS" ] && sleep "$BASE"
  done
  echo "::error::Could not staple $1: Apple accepted submission $ID but its ticket never became fetchable"
  return 1
}
for TARGET in "$@"; do
  staple "$TARGET"
done
