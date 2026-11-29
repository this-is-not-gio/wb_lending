# Deployment runbook

Single EC2 host (AWS `ap-southeast-2`), Docker Compose, Caddy for automatic HTTPS.

```
Internet --443--> Caddy --> backoffice (Next.js :3000) --server-side--> api (NestJS :3001) --> Postgres 16
```

Only Caddy publishes ports (80/443). The API and Postgres are reachable only on the Compose network, so every
call from a browser goes through the backoffice server, and the API still enforces all rules and permissions itself.

## Live environment
- URL: `https://13-238-61-231.sslip.io` (sslip.io name for the Elastic IP; no domain purchased)
- Host: `t3.small` Ubuntu 24.04, 20 GB, 2 GB swap. Security group: 80/443 open, 22 from the operator IP only.
- Secrets live only in `~/wb_lending/.env.production` on the host (mode 600). Never commit it.

## First deploy
```bash
git clone https://github.com/this-is-not-gio/wb_lending.git ~/wb_lending && cd ~/wb_lending
cp .env.production.example .env.production   # set POSTGRES_PASSWORD, JWT_SECRET (openssl rand -hex 32), SITE_ADDRESS
export COMPOSE_PARALLEL_LIMIT=1              # builds one image at a time; 2 GB RAM
docker compose --env-file .env.production -f docker-compose.prod.yml build
docker compose --env-file .env.production -f docker-compose.prod.yml up -d
```
`setup` runs migrations then the idempotent seed (staff, products, applicants, six demo cases) on every `up`.

## Redeploy
```bash
cd ~/wb_lending && git pull
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
```

## Operate
- Status: `docker compose --env-file .env.production -f docker-compose.prod.yml ps -a`
- Logs: `... logs -f api` (or `backoffice`, `caddy`, `setup`)
- Failure injection for the demo: `PUT /simulators/credit-bureau|core-banking|disbursement` with a staff token, or set
  `BUREAU_MODE` / `CORE_BANKING_MODE` / `DISBURSEMENT_MODE` in `.env.production` and `up -d`.
- Reset demo data: `docker compose ... down -v` (drops the Postgres volume), then `up -d`.

## Smoke test
1. `https://<SITE_ADDRESS>/login` returns 200 with a valid certificate.
2. Sign in as a seeded staff user; the case list shows the six demo cases.
3. API without a token returns 401.

## Limitations (state these in the design notes)
- Postgres runs on the same host as the app, with a Docker volume and no automated backups.
- Single host, no horizontal scaling or zero-downtime deploys.
- Images are built on the host. CI builds are a possible follow-up.
