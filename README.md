<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/brand/looma-cairn-lockup-dark.svg">
    <img src="public/brand/looma-cairn-lockup-light.svg" alt="Looma" width="320">
  </picture>
</p>

**Calm, private money tracking.** Looma is a soft, minimal personal finance app you host yourself.
It covers bank accounts, credit cards and cash in any currency, logs a transaction in a few taps,
and explains every money word in plain English (look for the **(?)**).

- **Your data, your database.** Each copy of Looma belongs to one person and talks only to *your* MongoDB.
- **Free to run.** Vercel free tier + MongoDB Atlas free tier (M0).
- **Installable** on your phone and laptop as an app (PWA).

> Status: Phase 1 (core). See [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md) for the roadmap.

## Run it locally

Requirements: Node 20+, pnpm, and Docker (for a local MongoDB).

```bash
pnpm install
docker run -d --name looma-mongo -p 27017:27017 -v looma-mongo-data:/data/db mongo:8
cp .env.example .env.local        # then set SESSION_SECRET (openssl rand -base64 32)
pnpm dev                          # http://localhost:3000
```

The first visit opens a short setup: choose your home currency and a password. That's it.

## Deploy your own (free)

> **Tip: deploy from a private repo.** If you connect a *public* repo to Vercel, GitHub shows your deployment URL
> in the repo's "Deployments" sidebar and on commit checks. Create a **private** repo (e.g. `looma-personal`),
> push this code to it, and connect *that* one to Vercel. See [Keeping your instance private](#keeping-your-instance-private).

1. **Database:** create a free cluster at [MongoDB Atlas](https://www.mongodb.com/atlas) → *Database Access*: add a user →
   *Network Access*: allow `0.0.0.0/0` (Vercel has no fixed IPs; your password-protected user is the gate) →
   copy the connection string and add a database name, e.g. `.../looma?retryWrites=true`.
2. **App:** import this repo on [Vercel](https://vercel.com/new) and set these environment variables:

   | Variable | Value |
   |---|---|
   | `MONGODB_URI` | your Atlas connection string |
   | `SESSION_SECRET` | a long random string (`openssl rand -base64 32`) |
   | `SETUP_CODE` | *(recommended)* any secret phrase; first-time setup asks for it so nobody else can claim your fresh deployment |

3. Open your deployment, finish setup, then on your phone use **Share → Add to Home Screen** (iOS) or **Install app** (Android/Chrome).

## Keeping your instance private

1. Create a private repo and add it as a second remote:
   ```bash
   gh repo create looma-personal --private
   git remote add personal https://github.com/<you>/looma-personal.git
   git push personal main
   ```
2. In Vercel, import **`looma-personal`** (not the public repo) and set the environment variables above for
   **Production only**.
3. In Vercel → Settings → Git, consider turning off preview deployments so branches don't get their own public URLs
   wired to your database.
4. To update your instance with new Looma changes: `git pull origin main && git push personal main`.

Looma also tells search engines not to index it (`robots.txt`, meta tags and an `X-Robots-Tag` header), so your
address won't show up in search results even if it leaks.

## Privacy & security

- Everything is stored in your database. Looma has no analytics, telemetry or third-party scripts.
- The only outside request is a once-a-day fetch of **public** exchange rates (open.er-api.com). None of your data is sent.
  You can also set rates by hand in Settings.
- Password hashed with bcrypt; signed, HTTP-only session cookie; login throttling; "sign out other devices".
- **Export everything** (JSON backup or CSV) from Settings at any time.

## How money is counted

- Amounts are stored as integer minor units (cents), never floats.
- Spending is counted **when you use the card**. Paying the card bill is a *transfer*, so purchases are never counted twice.
- Each transaction also stores its value in your home currency at that day's rate, so monthly totals stay stable.

## Development

```bash
pnpm test        # unit + database integration tests (in-memory MongoDB)
pnpm typecheck
pnpm lint
```

Code map:

| Path | What |
|---|---|
| `src/lib/domain/` | Pure finance logic (postings, card maths, FX, dates). Heavily tested. |
| `src/lib/server/` | Database access: accounts, transactions, categories, FX cache, auth |
| `src/lib/glossary.ts` | Every "(?)" explanation. Improvements and translations welcome. |
| `src/components/` | UI: quick-add, `<Term>` explainer, lists, forms |
| `src/app/` | Pages (Next.js App Router) and server actions |
