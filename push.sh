#!/bin/bash
# Push the current product to the GitHub repo implied by the origin remote.
# Requires env var: GITHUB_TOKEN (Personal Access Token with repo scope).
# Never hard-code a token inside this file.
set -e
cd "$(dirname "$0")"

TOKEN="$GITHUB_TOKEN"
if [ -z "$TOKEN" ]; then
  echo "❌ GITHUB_TOKEN env var is not set. Run: GITHUB_TOKEN='github_pat_...' ./push.sh"
  exit 1
fi

ORIGIN=$(git remote get-url origin)
# repo name from https://github.com/<login>/<repo>.git (tolerate .git or no extension)
REPO=$(echo "$ORIGIN" | sed -E 's#^.*github.com/[^/]+/([^/.]+)(\.git)?$#\1#')
LOGIN=$(echo "$ORIGIN" | sed -E 's#^.*github.com/([^/]+)/.*$#\1#')
DESCRIPTION="${DESCRIPTION:-⭐ Star Radar — Top 100 GitHub repo theo chủ đề}"

if [ -z "$REPO" ] || [ -z "$LOGIN" ]; then
  echo "❌ Could not parse repo from origin: $ORIGIN"
  exit 1
fi

HAS_REPO=$(curl -s -o /dev/null -w "%{http_code}" -H "Authorization: Bearer $TOKEN" "https://api.github.com/repos/$LOGIN/$REPO")
if [ "$HAS_REPO" != "200" ]; then
  echo "🔧 Creating repo $LOGIN/$REPO ..."
  curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github+json" -H "Content-Type: application/json" \
    -d "{\"name\":\"$REPO\",\"description\":\"$DESCRIPTION\",\"private\":false}" \
    https://api.github.com/user/repos >/dev/null
fi

git branch -M main
git push "https://x-access-token:$TOKEN@github.com/$LOGIN/$REPO.git" main

echo "🎉 Done → https://github.com/$LOGIN/$REPO"
