# Weather Pipeline Demo: Design

Date: 2026-12-01. Owner: JM (GitHub account `JMhex`). Approved by JM on 2026-12-01.

## Intent

Rudi set JM a challenge. The challenge checks whether JM can help with the database side of
the Sifiso project. JM builds the project, and Claude coaches. Success means a working
pipeline that JM can explain line by line to Rudi.

## Goals

- A small web page that calls public APIs to show and change data.
- A GitHub Actions pipeline with lint, format check, type check, unit tests, build, and audit.
- The pipeline runs on every push and on every pull request (PR).
- `develop` deploys a staging site. `main` deploys the live site. Both sites use GitHub Pages.
- Branch protection on `develop` and `main`.
- Separate staging and live databases. The repo holds the database schema as migrations.

## Non-goals

- User accounts with email or passwords.
- A polished visual design. Clean and readable is enough.
- End-to-end browser tests. A later step can add them.

## Anti-goals

- A secret key in the browser bundle. Only the Supabase public (anon) key goes in the bundle.
- A table that any stranger can wipe.
- Pipeline code that JM cannot explain.

## Approaches considered

| Option                           | Trade-off                                                   | Result     |
| -------------------------------- | ----------------------------------------------------------- | ---------- |
| Weather + Supabase saved places  | Most work. Real writes. Shows database skills.              | **Chosen** |
| Weather + crudcrud.com           | Real writes, but the endpoint expires after about 24 hours. | Rejected   |
| Fake-write API (JSONPlaceholder) | Simple, but the API keeps no change.                        | Rejected   |
| Weather only (read-only)         | Simple, but no `POST`, `PUT` or `DELETE`.                   | Rejected   |

Pages hosting: one Pages site per repo. `main` publishes to the root. `develop` publishes to
`/staging/`. Both live on the `gh-pages` branch. A second repo for staging was rejected because
it splits the project in two.

## Stack

- Vite + TypeScript, with no UI framework.
- ESLint (lint), Prettier (format), Vitest (unit tests with coverage).
- Open-Meteo forecast API and Open-Meteo geocoding API. Both need no key.
- Supabase (`@supabase/supabase-js`) for saved places.

## App behaviour

- The page shows the current weather and a 5-day forecast for each saved town.
- With no saved towns, the page shows **Montagu, Western Cape** (latitude -33.78, longitude 20.12).
- Search: the user types a town name. The geocoding API returns matches.
- Save a town: `POST` (insert) into `saved_places`.
- Rename a town or add a note: `PATCH` (update).
- Remove a town: `DELETE`.
- Units toggle: Celsius or Fahrenheit.
- `src/weather.ts` makes all Open-Meteo calls. `src/places.ts` makes all Supabase calls.
- Unit tests fake `fetch` and the Supabase client. Tests never call a real API.

## Data model

Table `saved_places`:

| Column       | Type               | Notes                                    |
| ------------ | ------------------ | ---------------------------------------- |
| `id`         | `uuid`             | Primary key, default `gen_random_uuid()` |
| `owner`      | `uuid`             | Default `auth.uid()`, not null           |
| `name`       | `text`             | Not null                                 |
| `latitude`   | `double precision` | Not null                                 |
| `longitude`  | `double precision` | Not null                                 |
| `note`       | `text`             | Nullable                                 |
| `created_at` | `timestamptz`      | Default `now()`                          |

Security:

- Each visitor gets an anonymous Supabase login, with no sign-up form.
- Row-level security is on. Each policy allows a row only when `owner = auth.uid()`.
- Policies cover `select`, `insert`, `update` and `delete`.

## Environments

| Branch    | Site path   | Supabase project  | GitHub Environment |
| --------- | ----------- | ----------------- | ------------------ |
| `develop` | `/staging/` | `weather-staging` | `staging`          |
| `main`    | `/` (root)  | `weather-live`    | `production`       |

Each GitHub Environment holds:

- Variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (public by design).
- Secrets: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_REF`
  (for migrations only, never in the bundle).

## Pipeline

`ci.yml`:

- Triggers: a push to any branch, and a PR into `develop` or `main`.
- It is also callable from `deploy.yml` (`workflow_call`).
- Steps: `npm ci`, lint, format check, type check, unit tests with coverage, build,
  `npm audit --audit-level=high`.

`deploy.yml`:

- Triggers: a push to `develop` or `main`.
- Job 1 calls `ci.yml`.
- Job 2 applies new migrations to the matching Supabase project with the Supabase CLI.
- Job 3 builds with the right base path and the right Environment variables, then publishes to
  `gh-pages`. A `develop` deploy writes only `/staging/`. A `main` deploy writes the root and
  keeps `/staging/`.
- One deploy at a time per branch (`concurrency`).

## Branch flow and protection

- Flow: `feature/*` → PR into `develop` → staging deploy → PR from `develop` into `main` →
  live deploy.
- Protection on `develop` and `main`:
  - Every change goes through a PR.
  - The CI checks must pass, and the branch must be up to date.
  - Force-push and branch deletion are blocked.
  - Required approvals: 0, because GitHub does not let an author approve their own PR.

## Working split

- JM types the pipeline files, every git command and every GitHub step, and opens and merges
  every PR.
- Claude gives the app code for JM to paste, and explains each step before JM runs it.
- Claude never commits, pushes or opens PRs.

## Left to the builder

- The page layout and the weather icons.
- The exact ESLint and Prettier rule set (start from the recommended configs).
- The coverage threshold (start at 80% for `src/weather.ts` and `src/places.ts`).
