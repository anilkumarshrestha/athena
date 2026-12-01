#!/usr/bin/env bash
# Deploy Athena to Cloud Run (one service: API + WebSocket + frontend).
#   ./scripts/deploy.sh            # first deploy and every redeploy
#   MIN_INSTANCES=1 ./scripts/deploy.sh   # scaling: shell, else .env, else defaults (min 0 / max 3)
# Optional: GOOGLE_OAUTH_CLIENT_ID=<web client id> for "Sign in with Google" (public, not a secret).
# Needs: gcloud logged in, project set, billing on. Creates (idempotent): Secret Manager secret
# for the Gemini key, a private media bucket, a service account with least privilege.
set -euo pipefail

cd "$(dirname "$0")/.."
PROJECT="$(gcloud config get-value project 2>/dev/null)"
# Shell value wins, else the key from .env (inline comments and quotes stripped), else the default.
from_env() {
  local v="${!1:-}"
  if [[ -z "$v" && -f .env ]]; then
    v="$(grep -E "^[[:space:]]*$1[[:space:]]*=" .env | tail -1 | cut -d= -f2- | sed -E 's/[[:space:]]+#.*$//; s/^[[:space:]"'\'']+//; s/[[:space:]"'\'']+$//' || true)"
  fi
  echo "${v:-$2}"
}
# Singapore: the finale venue, and Cloud Run domain mappings work there (not in asia-south1).
# REGION=asia-south1 deploys the old Mumbai service again.
REGION="$(from_env REGION asia-southeast1)"
# Vertex AI location for Gemini calls. "global" routes to the nearest serving region; the
# config.py default (us-central1) put every call on the far side of the Pacific.
GEMINI_LOCATION="$(from_env GOOGLE_CLOUD_LOCATION global)"
MIN_INSTANCES="$(from_env MIN_INSTANCES 0)"  # 0: scale to zero (cheap); 1 on demo days (no cold start)
MAX_INSTANCES="$(from_env MAX_INSTANCES 3)"  # any instance serves any request (Firestore + bucket; see step 4)
CONCURRENCY="$(from_env CONCURRENCY 80)"  # requests one instance takes at once (mostly waiting on Gemini)
# Rate limits count the caller's address from X-Forwarded-For, this many entries from the right.
# Check after a deploy: curl -H 'X-Forwarded-For: 1.2.3.4' $URL/api/health must show YOUR address.
PROXY_HOPS="$(from_env PROXY_HOPS 1)"
[[ "$MIN_INSTANCES" =~ ^[0-9]+$ && "$MAX_INSTANCES" =~ ^[0-9]+$ && "$CONCURRENCY" =~ ^[0-9]+$ ]] || {
  echo "MIN_INSTANCES/MAX_INSTANCES/CONCURRENCY must be whole numbers (got '$MIN_INSTANCES', '$MAX_INSTANCES', '$CONCURRENCY')" >&2; exit 1; }
if (( MIN_INSTANCES > MAX_INSTANCES )); then
  echo "MIN_INSTANCES ($MIN_INSTANCES) > MAX_INSTANCES ($MAX_INSTANCES)" >&2; exit 1
fi
SERVICE="athena"
# Bucket names are global and a bucket cannot move, so each region gets its own. The Mumbai
# bucket keeps its original name; it is the source copied from (step 2b).
OLD_BUCKET="athena-media-${PROJECT}"
if [[ "$REGION" == "asia-south1" ]]; then BUCKET="$OLD_BUCKET"; else BUCKET="athena-media-${PROJECT}-${REGION}"; fi
SA="athena-run@${PROJECT}.iam.gserviceaccount.com"

echo "project=$PROJECT region=$REGION gemini=$GEMINI_LOCATION bucket=$BUCKET"
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  secretmanager.googleapis.com speech.googleapis.com aiplatform.googleapis.com storage.googleapis.com \
  firestore.googleapis.com --quiet

# 1. Gemini key -> Secret Manager. Parsed the way the app parses .env (inline comments stripped);
#    never printed, never in the image.
gcloud secrets describe gemini-api-key >/dev/null 2>&1 || gcloud secrets create gemini-api-key --replication-policy=automatic
.venv/bin/python -c 'from athena.config import settings; print(settings().gemini_api_key, end="")' \
  | gcloud secrets versions add gemini-api-key --data-file=- >/dev/null

# 1b. Family cookie signing key (athena/family.py): created once, random, never printed.
#     Kept across deploys so families stay signed in.
if ! gcloud secrets describe family-secret >/dev/null 2>&1; then
  gcloud secrets create family-secret --replication-policy=automatic
  python3 -c 'import secrets; print(secrets.token_hex(32), end="")' | gcloud secrets versions add family-secret --data-file=- >/dev/null
fi

# 2. Private bucket for story illustrations (served through the API only). Spoken words and
#    sentences and their timings are shared there too (tts/), so "read to me" built on one
#    instance plays from another. Word pictures stay in the instance cache, warm-started from the image.
gcloud storage buckets describe "gs://${BUCKET}" >/dev/null 2>&1 || \
  gcloud storage buckets create "gs://${BUCKET}" --location="$REGION" --uniform-bucket-level-access --public-access-prevention

# 2b. Moved region: copy saved illustrations from the Mumbai bucket. Firestore keeps only the
#     media id (athena/media.py), so copied objects keep every saved story's pictures working.
#     Additive (no deletes), so re-running each deploy also picks up anything the old service
#     wrote since. The old bucket is never changed.
if [[ "$BUCKET" != "$OLD_BUCKET" ]] && gcloud storage buckets describe "gs://${OLD_BUCKET}" >/dev/null 2>&1; then
  echo "copying gs://${OLD_BUCKET} -> gs://${BUCKET}"
  gcloud storage rsync -r "gs://${OLD_BUCKET}" "gs://${BUCKET}"
fi

# 2c. Pre-made word pictures and fixed phrases (media/pictures, media/sounds) are made once
#     (scripts/warm_pictures.py, scripts/warm_sounds.py) and are not in git, but the Dockerfile
#     ships them. The bucket keeps the shared copy (shipped/): a checkout that has them sends
#     what is new, one that doesn't (a fresh clone, a worktree) takes them from there.
for d in pictures sounds; do
  if [[ -n "$(ls -A "media/$d" 2>/dev/null)" ]]; then
    gcloud storage rsync -r "media/$d" "gs://${BUCKET}/shipped/$d" --quiet
  else
    mkdir -p "media/$d"
    gcloud storage rsync -r "gs://${BUCKET}/shipped/$d" "media/$d" --quiet 2>/dev/null || true
  fi
  if [[ -z "$(ls -A "media/$d" 2>/dev/null)" ]]; then
    echo "media/$d is empty here and in gs://${BUCKET}/shipped/$d: deploy once from a checkout that has it" >&2
    echo "(or make it: scripts/warm_pictures.py / scripts/warm_sounds.py). Not deploying without it." >&2
    exit 1
  fi
done

# 3. Service account: read the secret, use the bucket, call Speech-to-Text, read/write Firestore.
gcloud iam service-accounts describe "$SA" >/dev/null 2>&1 || \
  gcloud iam service-accounts create athena-run --display-name="Athena Cloud Run"
gcloud secrets add-iam-policy-binding gemini-api-key --member="serviceAccount:$SA" --role=roles/secretmanager.secretAccessor --quiet >/dev/null
gcloud secrets add-iam-policy-binding family-secret --member="serviceAccount:$SA" --role=roles/secretmanager.secretAccessor --quiet >/dev/null
gcloud storage buckets add-iam-policy-binding "gs://${BUCKET}" --member="serviceAccount:$SA" --role=roles/storage.objectAdmin --quiet >/dev/null
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$SA" --role=roles/speech.client --condition=None --quiet >/dev/null
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$SA" --role=roles/datastore.user --condition=None --quiet >/dev/null
# GOOGLE_GENAI_USE_VERTEXAI=true below: without this every Gemini call is 403 PERMISSION_DENIED
# (aiplatform.endpoints.predict) and stories fall back to templates / the shelf.
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$SA" --role=roles/aiplatform.user --condition=None --quiet >/dev/null

# 3b. Open stories and maths first-try claims (athena/firestore_store.py) carry expire_at:
#     Firestore deletes them a week on. Housekeeping only: if it fails the deploy goes on.
for group in stories rounds; do
  if [[ -z "$(gcloud firestore fields describe expire_at --collection-group=$group --format='value(ttlConfig.state)' 2>/dev/null || true)" ]]; then
    gcloud firestore fields ttls update expire_at --collection-group=$group --enable-ttl --async --quiet \
      || echo "WARNING: could not turn on Firestore TTL for $group.expire_at (deploy continues)" >&2
  fi
done

# "Sign in with Google": the public Web client id, from the shell or else from .env.
GOOGLE_OAUTH_CLIENT_ID="${GOOGLE_OAUTH_CLIENT_ID:-$(.venv/bin/python -c 'from athena.config import settings; print(settings().google_oauth_client_id, end="")')}"

# 4. Build from source with Cloud Build and deploy.
#    Learners, open stories and story history in Firestore: they survive restarts and
#    scale-to-zero, and any instance serves any request (memory is only a cache).
#    Session affinity keeps a browser on one instance when it can (the cache's fast path;
#    the prepared "next" story lives there). Long timeout + affinity: WebSocket live follow-along.
gcloud run deploy "$SERVICE" \
  --source . \
  --region "$REGION" \
  --service-account "$SA" \
  --set-secrets "GEMINI_API_KEY=gemini-api-key:latest,FAMILY_SECRET=family-secret:latest" \
  --set-env-vars "GOOGLE_GENAI_USE_VERTEXAI=true,GOOGLE_CLOUD_PROJECT=${PROJECT},GOOGLE_CLOUD_LOCATION=${GEMINI_LOCATION},MEDIA_BUCKET=${BUCKET},STORE_BACKEND=firestore,PROXY_HOPS=${PROXY_HOPS},GOOGLE_OAUTH_CLIENT_ID=${GOOGLE_OAUTH_CLIENT_ID:-}" \
  --min-instances "$MIN_INSTANCES" --max-instances "$MAX_INSTANCES" --concurrency "$CONCURRENCY" \
  --cpu 2 --memory 2Gi --timeout 900 --session-affinity \
  --allow-unauthenticated \
  --quiet

URL="$(gcloud run services describe "$SERVICE" --region "$REGION" --format='value(status.url)')"
echo "deployed: $URL"
for i in 1 2 3; do  # a cold start can take a few seconds
  if curl -sf "$URL/api/health"; then echo " health ok"; break; fi
  [[ $i == 3 ]] && { echo "health check FAILED: $URL/api/health" >&2; exit 1; }
  sleep 5
done
# Rate limits must see the real caller, not a header the caller wrote:
seen="$(curl -sf -H 'X-Forwarded-For: 1.2.3.4' "$URL/api/health" | python3 -c 'import json,sys; print(json.load(sys.stdin)["client"])' || true)"
if [[ "$seen" == "1.2.3.4" ]]; then
  echo "WARNING: rate limits trust a client-written X-Forwarded-For (PROXY_HOPS=$PROXY_HOPS is too high?)" >&2
else
  echo "rate limits count this machine as $seen (should be your public address)"
fi
