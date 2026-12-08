# Our Space

A private PWA for couples: days together, calendar with photos, lists, places map, love notes,
cycle tracker, monthly recap, an optional 18+ intimacy guide, and fully custom themes.
Every couple gets its own private space (multi-tenant), created by sign-up and an invite code.

## Layout

| Folder   | What                                                              |
| -------- | ----------------------------------------------------------------- |
| `web/`   | Vite + React + Tailwind PWA (static files)                        |
| `api/`   | Hono API on AWS Lambda (auth, data, photo upload URLs)            |
| `infra/` | AWS CDK: DynamoDB, private S3, Lambda, CloudFront (eu-west-1)     |

## Deploy

```powershell
npm install
npm run icons        # once: PWA icons
npm run deploy       # builds web, then cdk deploy
```

The site URL is printed as `SiteUrl`. On iPhone: open it in Safari, Share, Add to Home Screen.

## Local development

Local runs use a **separate** DynamoDB table so test data never touches real couples.

```powershell
$env:TABLE_NAME="our-space-dev"; $env:BUCKET_NAME="<PhotoBucket output>"; $env:AWS_REGION="eu-west-1"
npm run dev:api      # http://localhost:8787
npm run dev:web      # http://localhost:5173 (proxies /api)
```

## Data model (one table, partition per couple)

- `USER#<username>` / `PROFILE`: login (scrypt hash) and its couple id
- `C#<coupleId>` / `META`, `SETTINGS`, `MEMBER#..`, `EVENT#..`, `PHOTO#<date>#..`, `ACH#<date>#..`,
  `PLACE#..`, `LIST#..`, `NOTE#..`, `PERIOD#<date>`, `LOVE#..`, `INTI#..`
- Photos live in S3 under `c/<coupleId>/...` and are only served through the authenticated API.

## Before selling

Billing (Stripe), a custom domain, a privacy policy and terms, email for password recovery,
and per-couple storage limits are not built yet. `META.plan` / `trialEndsAt` are ready for it.

## CI/CD (GitHub Actions)

- `.github/workflows/ci.yml` runs on every push and pull request: install, typecheck, build the web app.
- `.github/workflows/deploy.yml` deploys to AWS (eu-west-1) after CI succeeds on `main`, or on demand from the Actions tab.
  It signs in to AWS with GitHub OIDC, so no AWS keys are stored in GitHub.

To switch deploys on, create an IAM role that trusts `token.actions.githubusercontent.com` for this repository and
may assume the CDK bootstrap roles (`cdk-hnb659fds-*`), then add its ARN as the repository variable `AWS_ROLE_ARN`.
Until that variable exists, the deploy workflow is skipped.

## Limits and bot protection

- Photo storage per couple: 2 GB (`api/src/lib/limits.ts`, env `STORAGE_LIMIT_MB`), 6 MB per image, 600 upload requests a day.
- Sign-up and join use a proof-of-work puzzle, a honeypot field, a minimum time on the form, single-use puzzles,
  and per-address and daily limits (`api/src/lib/guard.ts`).
- Privacy Policy and Terms live in `web/src/pages/Legal.tsx`. They are templates: add your company name and contact
  address, and have them reviewed before selling.
