#!/usr/bin/env bash
#
# Build + start the app, configure Nginx as reverse proxy, and get an SSL cert.
# Run this from inside the repo root, after 01-vps-setup.sh, and after your .env
# file (root of the repo, based on .env.example) is filled in with real secrets.
#
# Re-run any time you deploy an update (git pull already done, or do it first).
#
# Usage:
#   sudo DOMAIN=api.trytutoria.com EXTRA_DOMAINS="trytutoria.com www.trytutoria.com" \
#        EMAIL=you@example.com ./deploy/02-deploy.sh
#
# DOMAIN is the API address (the app talks to it). EXTRA_DOMAINS are further names that serve the
# same thing (the public website); each needs a DNS A record before the SSL step.

set -euo pipefail

if [[ $EUID -ne 0 ]]; then
  echo "Run this as root (sudo ./deploy/02-deploy.sh)" >&2
  exit 1
fi

DOMAIN="${DOMAIN:-api.trytutoria.com}"
EXTRA_DOMAINS="${EXTRA_DOMAINS:-}"
# The name the website, admin dashboard and web app are served from.
WEB_DOMAIN="${EXTRA_DOMAINS%% *}"
WEB_DOMAIN="${WEB_DOMAIN:-$DOMAIN}"
CERT_ARGS=(-d "$DOMAIN")
for d in $EXTRA_DOMAINS; do CERT_ARGS+=(-d "$d"); done
EMAIL="${EMAIL:-}"

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

if [[ ! -f .env ]]; then
  echo "No .env file at repo root. Copy .env.example to .env and fill in real values first:" >&2
  echo "  DATABASE_URL, JWT_SECRET, QDRANT_API_URL, QDRANT_API_SECRET, GEMINI_API_KEY (or OPENAI_API_KEY with LLM_PROVIDER=openai)" >&2
  exit 1
fi

if [[ -z "$EMAIL" ]]; then
  echo "Set EMAIL (for Let's Encrypt registration/renewal notices), e.g.:" >&2
  echo "  sudo EMAIL=you@example.com ./deploy/02-deploy.sh" >&2
  exit 1
fi

echo "==> Building and starting the app (server + ai-service)"
docker compose build
docker compose up -d

echo "==> Waiting for the server to respond on 127.0.0.1:3001"
for _ in $(seq 1 30); do
  if curl -sSf http://127.0.0.1:3001 >/dev/null 2>&1; then
    break
  fi
  sleep 2
done

echo "==> Building the website and the admin dashboard"
# Built inside a throwaway Node container so the VPS needs no Node install. Output goes to
# /var/www/tutoria, which Nginx serves directly: the site at /, the dashboard at /admin.
WEB_ROOT=/var/www/tutoria
rm -rf admin/dist
docker run --rm -v "$REPO_ROOT/admin":/app -w /app -e VITE_API_URL=/api node:22-alpine \
  sh -c "npm install -g pnpm@10 >/dev/null && pnpm install --frozen-lockfile && pnpm build"

echo "==> Building the web app (Flutter, in a throwaway container; the first run downloads a large image)"
# The web app is served at /app/ and reaches the API through /api on its own site, so the browser
# makes no cross-site requests.
rm -rf app/build/web
# A failed web build must not block the rest of the deploy: the API and website still go out.
# The Flutter version must match what the app was built and tested with (see app/pubspec.yaml).
FLUTTER_VERSION="${FLUTTER_VERSION:-3.47.5}"
if ! docker run --rm -v "$REPO_ROOT/app":/app -v tutoria-flutter-sdk:/sdk \
  -v "$REPO_ROOT/deploy/build-web.sh":/build-web.sh:ro -w /app \
  -e FLUTTER_VERSION="$FLUTTER_VERSION" -e WEB_DOMAIN="$WEB_DOMAIN" \
  ghcr.io/cirruslabs/flutter:stable sh /build-web.sh; then
  echo "!! The web app did not build. Continuing without it; see the output above." >&2
fi

mkdir -p "$WEB_ROOT"
rm -rf "$WEB_ROOT/admin" "$WEB_ROOT/app"
cp -r site/. "$WEB_ROOT/"
cp -r admin/dist "$WEB_ROOT/admin"
[[ -d app/build/web ]] && cp -r app/build/web "$WEB_ROOT/app"
# the container ran as root; hand the build output back so later git/pnpm runs aren't blocked
chown -R "$(stat -c '%u:%g' "$REPO_ROOT")" admin/dist admin/node_modules app/build app/.dart_tool app/pubspec.lock 2>/dev/null || true
chmod -R a+rX "$WEB_ROOT"

echo "==> Writing Nginx site config for $DOMAIN $EXTRA_DOMAINS"
# Proxy settings shared by every route that reaches the server.
PROXY="proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        # generous timeout: chat requests go through Qdrant + the AI provider and can take a while
        proxy_read_timeout 60s;"

# The public website, the admin dashboard and the /api route the dashboard uses.
WEB_LOCATIONS="
    root /var/www/tutoria;

    # The public website and its legal pages.
    location = / { try_files /index.html =404; }
    location ~ ^/(privacy|terms|delete-account)/?\$ { try_files /\$1/index.html =404; }
    location = /style.css { expires 1h; }
    location /fonts/ { expires 30d; }
    location /img/ { expires 30d; }

    # The admin dashboard (a single-page app). It reaches the API through /api below, because
    # the API's own /admin/... routes would otherwise collide with this path.
    location = /admin { return 301 /admin/; }
    location /admin/ { try_files \$uri \$uri/ /admin/index.html; }
    location /admin/assets/ { expires 1y; add_header Cache-Control \"public, immutable\"; }

    # The web app for parents and learners (Flutter). Kept fresh: the browser re-checks it each visit.
    location = /app { return 301 /app/; }
    location /app/ { try_files \$uri \$uri/ /app/index.html; add_header Cache-Control \"no-cache\"; }

    # /api/foo -> the server's /foo (used by the dashboard and the web app).
    location /api/ {
        rewrite ^/api/(.*)\$ /\$1 break;
        proxy_pass http://127.0.0.1:3001;
        $PROXY
    }"

API_LOCATION="
    # The API the mobile app talks to.
    location / {
        proxy_pass http://127.0.0.1:3001;
        $PROXY
    }"

if [[ -n "$EXTRA_DOMAINS" ]]; then
  # Two sites: $DOMAIN is only the API, the extra names are the website and admin dashboard.
  cat > "/etc/nginx/sites-available/$DOMAIN" <<NGINX
server {
    listen 80;
    server_name $DOMAIN;
    # Homework photos and voice recordings are uploads; nginx's 1 MB default would reject them.
    client_max_body_size 12m;
$API_LOCATION
}

server {
    listen 80;
    server_name $EXTRA_DOMAINS;
    client_max_body_size 12m;
$WEB_LOCATIONS
}
NGINX
else
  # One name for everything: the website and dashboard first, the API for all other paths.
  cat > "/etc/nginx/sites-available/$DOMAIN" <<NGINX
server {
    listen 80;
    server_name $DOMAIN;
    client_max_body_size 12m;
$WEB_LOCATIONS
$API_LOCATION
}
NGINX
fi

ln -sf "/etc/nginx/sites-available/$DOMAIN" "/etc/nginx/sites-enabled/$DOMAIN"
nginx -t
systemctl reload nginx

echo "==> Requesting SSL certificate for $DOMAIN"
echo "    (every name needs a DNS A record pointing at this server's IP, or this fails)"
certbot --nginx "${CERT_ARGS[@]}" --expand --non-interactive --agree-tos -m "$EMAIL" --redirect

echo ""
echo "============================================================"
echo " Deployed. https://$DOMAIN   (admin: https://$DOMAIN/admin/)"
echo "============================================================"
echo ""
echo "Point the Flutter app's API_BASE_URL at:  https://$DOMAIN"
echo "Certbot installed a systemd timer for automatic renewal — nothing more to do there."
echo "============================================================"
