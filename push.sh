#!/bin/bash
# Push the entire cute-games pack to one public repo.
# Requires env var: GITHUB_TOKEN (Personal Access Token with repo scope).
# Never hard-code a token inside this file.
set -e
cd "$(dirname "$0")"

REPO="cute-games"
DESCRIPTION="🎀 Cute candy-crush-style games — match-3, endless flyer, catcher, memory, tap-pop, rhythm"

if [ -z "$GITHUB_TOKEN" ]; then
  echo "❌ GITHUB_TOKEN env var is not set."
  echo "   Run: GITHUB_TOKEN='github_pat_...' ./push.sh"
  exit 1
fi

LOGIN=$(curl -s -H "Authorization: Bearer $GITHUB_TOKEN" https://api.github.com/user | python3 -c "import sys,json; print(json.load(sys.stdin).get('login',''))")
if [ -z "$LOGIN" ]; then
  echo "❌ Could not authenticate with GITHUB_TOKEN. Check the token."
  exit 1
fi

HAS_REPO=$(curl -s -o /dev/null -w "%{http_code}" -H "Authorization: Bearer $GITHUB_TOKEN" "https://api.github.com/repos/$LOGIN/$REPO")
if [ "$HAS_REPO" = "200" ]; then
  echo "✅ Repo $LOGIN/$REPO already exists."
else
  echo "🔧 Creating repo $LOGIN/$REPO ..."
  curl -s -X POST -H "Authorization: Bearer $GITHUB_TOKEN" -H "Accept: application/vnd.github+json" -H "Content-Type: application/json" \
    -d "{\"name\":\"$REPO\",\"description\":\"$DESCRIPTION\",\"private\":false}" \
    https://api.github.com/user/repos >/dev/null
  if [ $? -ne 0 ]; then echo "❌ GitHub API call failed (check token scope: needs 'repo')."; exit 1; fi
  echo "✅ Repo created."
fi

if ! git remote get-url origin >/dev/null 2>&1; then
  git remote add origin "https://github.com/$LOGIN/$REPO.git"
fi

git branch -M main

# Push using token via x-access-token, non-interactive
git push "https://x-access-token:$GITHUB_TOKEN@github.com/$LOGIN/$REPO.git" main

echo ""
echo "🎉 Done → https://github.com/$LOGIN/$REPO"
