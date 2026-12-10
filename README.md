# Our Space

A private PWA for couples: days together, calendar with photos, lists, places map, love notes,
cycle tracker, monthly recap, an optional 18+ intimacy guide, and fully custom themes.
Every couple gets its own private space (multi-tenant), created by sign-up and an invite code.

**Live demo:** https://dyxuj7r9zz6zo.cloudfront.net/

## Screenshots

Demo data (made-up couple), phone size. The home screen shows one greeting button that changes with the time of day. The map background is blank here because the screenshots were taken offline.

### Install it as an app (PWA)

<img src="docs/screenshots/pwa.png" width="640" alt="Our Space installed on a phone home screen">

One partner creates the space and gets an invite code (shown on Home). The other taps **Join** on the sign-in screen and enters it. The code works for 7 days.

### Pages

| Sign in | Join with invite code | Invite code on Home | Home (morning) |
| :-: | :-: | :-: | :-: |
| <img src="docs/screenshots/login.png" width="180" alt="Sign in"> | <img src="docs/screenshots/join.png" width="180" alt="Join with invite code"> | <img src="docs/screenshots/invite-code.png" width="180" alt="Invite code on Home"> | <img src="docs/screenshots/home-morning.png" width="180" alt="Home (morning)"> |

| Home (night) | Chat | Calendar | Album |
| :-: | :-: | :-: | :-: |
| <img src="docs/screenshots/home-night.png" width="180" alt="Home (night)"> | <img src="docs/screenshots/chat.png" width="180" alt="Chat"> | <img src="docs/screenshots/calendar.png" width="180" alt="Calendar"> | <img src="docs/screenshots/album.png" width="180" alt="Album"> |

| Lists | Places map | Love notes | Cycle |
| :-: | :-: | :-: | :-: |
| <img src="docs/screenshots/lists.png" width="180" alt="Lists"> | <img src="docs/screenshots/map.png" width="180" alt="Places map"> | <img src="docs/screenshots/letters.png" width="180" alt="Love notes"> | <img src="docs/screenshots/cycle.png" width="180" alt="Cycle"> |

| Monthly recap | Games | Intimacy (18+) | Settings |
| :-: | :-: | :-: | :-: |
| <img src="docs/screenshots/recap.png" width="180" alt="Monthly recap"> | <img src="docs/screenshots/games.png" width="180" alt="Games"> | <img src="docs/screenshots/intimacy.png" width="180" alt="Intimacy (18+)"> | <img src="docs/screenshots/settings.png" width="180" alt="Settings"> |

| More |
| :-: |
| <img src="docs/screenshots/more.png" width="180" alt="More"> |

## Home screen buttons

- **💗 I miss you**: sends your partner a push notification ("thinking of you"). Up to 20 an hour.
- **☀️ Good morning / 🌙 Good night**: one button that follows the hour on your device.
  - 05:00 to 11:59 it says Good morning, 20:00 to 04:59 it says Good night, and in the afternoon it is hidden.
  - Each person can send **one good morning and one good night per day**. After sending, the button stays on
    "sent ✓" until the period changes. The server enforces this (`POST /greet`, `GET /greet?day=YYYY-MM-DD`).
  - Hours after midnight still count as the evening before, so a 1 am good night is not a second one.
  - The partner gets a short push: "Good morning ☀️" or "Good night 🌙".
- No push notification is shown while the app is open on screen, on any page. Notifications only appear when the app is closed or in the background (`web/public/push-sw.js`).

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
  `PLACE#..`, `LIST#..`, `NOTE#..`, `PERIOD#<date>`, `LOVE#..`, `INTI#..`, `MISS#<user>`, `GREET#<user>#<day>#<morning|night>`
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
