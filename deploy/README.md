# VPS Deployment

Two scripts, run in order, on a fresh Ubuntu/Debian VPS.

## Prerequisites

- A fresh Ubuntu or Debian VPS with root/sudo access
- This repo cloned onto it (`git clone git@github.com:abubakarmunir712/tutoria.git && cd tutoria`)
- DNS A records for `api.trytutoria.com`, `trytutoria.com` and `www.trytutoria.com` pointed at the VPS's IP address (needed before step 3, for SSL). Leave out `EXTRA_DOMAINS` if you only want the API name for now

## 1. Provision the machine (once)

```bash
sudo ./deploy/01-vps-setup.sh
```

Installs Docker, native PostgreSQL (not containerized — matches local dev), Nginx, Certbot, and configures the firewall. At the end it prints a `DATABASE_URL` with a freshly generated password — **copy it**, it's not saved anywhere else.

## 2. Configure secrets

```bash
cp .env.example .env
```

Fill in `.env` with:
- `DATABASE_URL` — from step 1's output
- `JWT_SECRET` — generate one: `openssl rand -hex 48`
- `QDRANT_API_URL`, `QDRANT_API_SECRET` — your Qdrant Cloud cluster
- `LLM_PROVIDER` — `openai` or `gemini`, and the matching key: `OPENAI_API_KEY` (or `OPEN_API_KEY`) / `GEMINI_API_KEY`
- `PUBLIC_BASE_URL` — `https://api.trytutoria.com`; theTeller sends customers back to it after paying
- `THETELLER_MERCHANT_ID`, `THETELLER_API_USER`, `THETELLER_API_KEY`, `THETELLER_MODE` — leave empty until you have keys (buying credits stays off); see *Credits and payments* below

## 3. Deploy

```bash
sudo DOMAIN=api.trytutoria.com EXTRA_DOMAINS="trytutoria.com www.trytutoria.com" \
  EMAIL=you@example.com ./deploy/02-deploy.sh
```

Builds the public website (`site/`) and the admin dashboard (`admin/`, in a throwaway Node container, so Docker must be running), starts `server` + `ai-service` via Docker Compose, sets up Nginx as a reverse proxy (only the app port is bound to `127.0.0.1`, Nginx on 80/443 is the real public entry point), and gets an SSL cert via Certbot (auto-renews via the systemd timer Certbot installs).

## Redeploying after code changes

```bash
git pull
sudo ./deploy/02-deploy.sh   # DOMAIN/EMAIL only needed again if unset in your shell
```

`docker compose build` + `up -d` picks up the new code; Nginx/SSL config is untouched (safe to re-run, it's idempotent).

## What is served where

With `EXTRA_DOMAINS` set (the normal setup), the two names are separate sites:

| URL | What |
|---|---|
| `https://api.trytutoria.com/...` | Only the API the mobile app uses |
| `https://trytutoria.com/`, `/privacy/`, `/terms/`, `/delete-account/` | The public website (static files from `site/`, served by Nginx from `/var/www/tutoria`) |
| `https://trytutoria.com/app/` | The web app for parents and learners: the same Flutter app as on phones, built for the browser by the deploy script (a throwaway container; the first run downloads the Flutter SDK, which takes several minutes) and calling `/api` on the same site |
| `https://trytutoria.com/admin/` | The admin dashboard (built from `admin/`). It calls `/api/...` on the same site, which Nginx forwards to the server, so no cross-site setup is needed |

Without `EXTRA_DOMAINS`, `DOMAIN` serves all of the above on one name.

The legal pages contain highlighted `[Insert ...]` placeholders (legal entity name, privacy email, address, phone). Fill them in `site/privacy/index.html` and `site/terms/index.html` and redeploy. The drafts also say they need review by a Ghana-qualified lawyer before publication.

## Credits and payments

Every AI request is measured in tokens (input, output and cached, as the AI provider reports them), priced from the model's price, and turned into credits (`credits = USD cost x credits per USD`). Money amounts stay in USD; the credits rate, the cedi rate and the model prices are all edited in the admin dashboard under **Credits and billing**.

**Going live, in this order:**

1. Deploy (`git pull`, `sudo ./deploy/02-deploy.sh`). The migration adds the billing tables and starting model prices. Nothing is charged yet: usage is only measured.
2. In the dashboard, open *Credits and billing*. Check each model price marked **check price** and click *Price is right* (or correct it). Set *Cedis per US dollar* to the current rate.
3. Put the theTeller keys in `.env` (`THETELLER_MODE="test"` first) and run `sudo ./deploy/02-deploy.sh` again. Buy a pack from the app and pay with a theTeller test card or mobile money number. The payment shows under *Recent payments* and the credits arrive in the account.
4. When you are happy: give existing accounts launch credits (*Give credits to existing accounts*), then tick **Charge credits** and save. From then on requests are deducted and stopped at zero.
5. When theTeller switches your account live, change `THETELLER_MODE` to `live` and use the live keys.

Credits are only added after the server asks theTeller whether the payment really went through; the redirect back to `/billing/return` is never trusted on its own.
