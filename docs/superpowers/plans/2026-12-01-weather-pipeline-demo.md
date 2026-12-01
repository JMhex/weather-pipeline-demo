# Weather Pipeline Demo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> **This run:** JM drives and Claude coaches. JM types every command, every pipeline file and every git step. Claude explains each step first, gives app code to paste, and never commits, pushes or opens PRs.

**Goal:** A weather page for saved towns (default Montagu) with a GitHub Actions pipeline that tests every push, deploys `develop` to a staging site and `main` to a live site, with a separate Supabase database for each.

**Architecture:** A static Vite + TypeScript page. `src/weather.ts` calls Open-Meteo. `src/places.ts` calls Supabase. `ci.yml` runs the checks. `deploy.yml` calls `ci.yml`, applies migrations, builds, and publishes to the `gh-pages` branch (`/` for `main`, `/staging/` for `develop`).

**Tech Stack:** Node 24, Vite, TypeScript, ESLint (flat config + typescript-eslint), Prettier, Vitest + `@vitest/coverage-v8`, `@supabase/supabase-js`, Supabase CLI, GitHub Actions, `peaceiris/actions-gh-pages@v4`, GitHub Pages.

**Spec:** `docs/design.md`

## Global Constraints

- Repo: `JMhex/weather-pipeline-demo`, public. Local folder: `C:\Users\Olivier Potgieter\Documents\weather-pipeline-demo`.
- Default town: Montagu, Western Cape, latitude -33.78, longitude 20.12.
- Branches: `main` (live), `develop` (staging), `feature/*` (work). Every change reaches `develop` and `main` by PR.
- Only the Supabase URL and the public key (called "publishable key" or "anon key") go in the bundle. The access token, the database password and the project ref stay in GitHub secrets.
- GitHub Environments: `staging` (branch `develop` only) and `production` (branch `main` only).
- Supabase projects: `weather-staging` and `weather-live`.
- Coverage threshold: 80% lines for `src/weather.ts` and `src/places.ts`.
- Claude never reads `.env` or `.env.local`. JM fills them in. Claude reads `.env.example` only.
- Before each GitHub step, check `gh auth status --active` shows **JMhex**.

## Review Focus

1. A town search with no matches: Open-Meteo leaves out the `results` key. `searchTowns` returns `[]`, and the page says "No towns found". (Task 4 test.)
2. Open-Meteo returns HTTP 429 or 500: the function throws an `Error` that names the status, and the page shows the message. (Task 4 test.)
3. An empty or whitespace-only search: no network call, and the result is `[]`. (Task 4 test.)
4. A Supabase write fails (row-level security denies it, or the project is paused): the function throws an `Error` with Supabase's message. (Task 6 test.)
5. A build with no Supabase variables (for example a fork or a local run without `.env.local`): the page still shows the Montagu weather and shows "Saved places are not available". (Task 7, `getSupabase()` returns `null`.)

---

### Task 1: Repo, scaffold and local checks

**Files:**

- Create: Vite `vanilla-ts` template files, `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `vitest.config.ts`, `.env.example`
- Modify: `package.json` (scripts), `.gitignore` (add `.env*` but keep `.env.example`, `coverage`)

**Interfaces:**

- Produces: npm scripts `lint`, `format:check`, `typecheck`, `test`, `test:coverage`, `build`. Every later task and both workflows call these names.

- [ ] **Step 1:** In the project folder, run `npm create vite@latest . -- --template vanilla-ts`. Choose "Ignore files and continue" (the folder already holds `docs/`).
- [ ] **Step 2:** Install the dev tools: `npm i -D eslint @eslint/js typescript-eslint eslint-config-prettier prettier vitest @vitest/coverage-v8`.
- [ ] **Step 3:** Set these scripts in `package.json`:
  - `"lint": "eslint ."`
  - `"format:check": "prettier --check ."`
  - `"typecheck": "tsc --noEmit"`
  - `"test": "vitest run"`
  - `"test:coverage": "vitest run --coverage"`
  - `"build": "vite build"`
- [ ] **Step 4:** Write `eslint.config.js` (recommended `@eslint/js` + `typescript-eslint` recommended + `eslint-config-prettier`, ignore `dist`, `coverage`). Write `vitest.config.ts` with `environment: 'node'`, coverage `include: ['src/weather.ts', 'src/places.ts']` and no thresholds yet (Task 4 adds them). Write `.env.example` with `VITE_SUPABASE_URL=` and `VITE_SUPABASE_ANON_KEY=`.
- [ ] **Step 5:** Run `npm run lint; npm run format:check; npm run typecheck; npm run build`. Expected: all pass. Run `npx prettier --write .` first if the format check fails.
- [ ] **Step 6:** Create the repo and the first commit:
  ```bash
  git init -b main
  git add .
  git commit -m "chore: scaffold Vite app with lint, format and test tooling"
  gh repo create JMhex/weather-pipeline-demo --public --source . --push
  git switch -c develop
  git push -u origin develop
  ```
  Expected: both branches are on GitHub.

### Task 2: CI workflow

**Files:**

- Create: `.github/workflows/ci.yml`, `src/sanity.test.ts` (one trivial test, removed in Task 4)

**Interfaces:**

- Produces: workflow `CI`, job `checks` (the status check name for Task 3), callable via `workflow_call`.

- [ ] **Step 1:** `git switch -c feature/ci`.
- [ ] **Step 2:** Write `.github/workflows/ci.yml`:
  ```yaml
  name: CI
  on:
    push:
      branches-ignore: [main, develop] # deploy.yml runs CI for these two
    pull_request:
      branches: [main, develop]
    workflow_call:
  permissions:
    contents: read
  jobs:
    checks:
      runs-on: ubuntu-latest
      steps:
        - uses: actions/checkout@v5
        - uses: actions/setup-node@v5
          with:
            node-version: 24
            cache: npm
        - run: npm ci
        - run: npm run lint
        - run: npm run format:check
        - run: npm run typecheck
        - run: npm run test:coverage
        - run: npm run build
        - run: npm audit --audit-level=high
  ```
- [ ] **Step 3:** Add `src/sanity.test.ts` with `expect(1 + 1).toBe(2)`, so Vitest finds a test and does not fail with "No test files found".
- [ ] **Step 4:** Commit, push, and watch it run: `git push -u origin feature/ci`, then `gh run watch`. Expected: job `checks` is green.
- [ ] **Step 5:** `gh pr create --base develop --fill`, wait for green, then `gh pr merge --merge`.

### Task 3: Branch protection

**Files:** none (GitHub settings).

- [ ] **Step 1:** In GitHub, open **Settings → Rules → Rulesets → New branch ruleset**. Name: `protect-main-develop`. Enforcement: Active. Targets: `main` and `develop`.
- [ ] **Step 2:** Turn on: "Restrict deletions", "Block force pushes", "Require a pull request before merging" (required approvals: 0), "Require status checks to pass" with check `checks` and "Require branches to be up to date".
- [ ] **Step 3:** Prove it: on `develop`, make a trivial commit and run `git push`. Expected: GitHub rejects the push. Then reset the commit: `git reset --hard origin/develop`.

### Task 4: Weather module (TDD)

**Files:**

- Create: `src/weather.ts`, `src/weather.test.ts`, `src/config.ts`
- Delete: `src/sanity.test.ts`

**Interfaces:**

- Produces:
  - `type Unit = 'celsius' | 'fahrenheit'`
  - `type Town = { name: string; region?: string; country: string; latitude: number; longitude: number }`
  - `type Forecast = { current: { temperature: number; humidity: number; windSpeed: number; code: number }; daily: { date: string; max: number; min: number; precipitation: number; code: number }[] }`
  - `searchTowns(query: string): Promise<Town[]>`
  - `getForecast(latitude: number, longitude: number, unit: Unit): Promise<Forecast>`
  - `describeWeatherCode(code: number): string`
  - `src/config.ts`: `DEFAULT_TOWN: Town = { name: 'Montagu', region: 'Western Cape', country: 'South Africa', latitude: -33.78, longitude: 20.12 }`

- [ ] **Step 1:** `git switch develop; git pull; git switch -c feature/weather`.
- [ ] **Step 2:** Write the failing tests in `src/weather.test.ts` (stub `fetch` with `vi.stubGlobal`):
  - `searchTowns('Montagu')` calls a URL that starts with `https://geocoding-api.open-meteo.com/v1/search?name=Montagu&count=5` and maps `admin1` to `region`.
  - `searchTowns('Saint-Étienne')` URL-encodes the name.
  - `searchTowns('   ')` returns `[]` and `fetch` is not called.
  - `searchTowns('zzzz')` returns `[]` when the response has no `results` key.
  - `getForecast(-33.78, 20.12, 'fahrenheit')` calls `https://api.open-meteo.com/v1/forecast` with `current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code`, `daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum`, `forecast_days=5`, `timezone=auto`, `temperature_unit=fahrenheit`, and maps the response to `Forecast`.
  - `getForecast` with `unit 'celsius'` leaves out `temperature_unit`.
  - A 500 response makes both functions reject with an error whose message contains `500`.
  - `describeWeatherCode`: `0 → 'Clear sky'`, `2 → 'Partly cloudy'`, `63 → 'Rain'`, `95 → 'Thunderstorm'`, `1234 → 'Unknown'`.
- [ ] **Step 3:** Run `npm test`. Expected: FAIL (module not found).
- [ ] **Step 4:** Implement `src/weather.ts` and `src/config.ts`. Weather codes follow the WMO table: 0 Clear sky, 1 Mainly clear, 2 Partly cloudy, 3 Overcast, 45/48 Fog, 51–57 Drizzle, 61–67 Rain, 71–77 Snow, 80–82 Rain showers, 95–99 Thunderstorm, else Unknown.
- [ ] **Step 5:** Add `thresholds: { lines: 80 }` to the coverage block in `vitest.config.ts`. Run `npm run test:coverage`. Expected: PASS, with `src/weather.ts` at or above 80% lines.
- [ ] **Step 6:** Commit, push, open a PR into `develop`, wait for `checks` to go green, and merge.

### Task 5: Supabase projects and the first migration

**Files:**

- Create: `supabase/config.toml` (from `supabase init`), `supabase/migrations/20261201000000_saved_places.sql`

- [ ] **Step 1:** Create a free account at supabase.com. Create two projects, `weather-staging` and `weather-live`, in a region near Cape Town. Store both database passwords in a password manager.
- [ ] **Step 2:** In each project, open **Authentication → Sign In / Providers** and turn on **Allow anonymous sign-ins**.
- [ ] **Step 3:** `git switch -c feature/schema`, then run `npx supabase init`.
- [ ] **Step 4:** Write the migration (exact copy, because the security rules are the spec):
  ```sql
  create table public.saved_places (
    id uuid primary key default gen_random_uuid(),
    owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
    name text not null check (length(name) between 1 and 100),
    latitude double precision not null,
    longitude double precision not null,
    note text check (note is null or length(note) <= 280),
    created_at timestamptz not null default now()
  );

  alter table public.saved_places enable row level security;

  create policy "owner can read"   on public.saved_places for select to authenticated using (owner = auth.uid());
  create policy "owner can insert" on public.saved_places for insert to authenticated with check (owner = auth.uid());
  create policy "owner can update" on public.saved_places for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
  create policy "owner can delete" on public.saved_places for delete to authenticated using (owner = auth.uid());
  ```
- [ ] **Step 5:** Apply it to **staging only**, by hand, to learn the commands that Task 9 automates:
      `npx supabase login`, `npx supabase link --project-ref <staging-ref>`, `npx supabase db push`.
      Expected: the Supabase dashboard shows table `saved_places` with RLS enabled. Do not push to `weather-live` by hand.
- [ ] **Step 6:** Commit, push, open a PR into `develop`, and merge when green.

### Task 6: Places module (TDD)

**Files:**

- Create: `src/places.ts`, `src/places.test.ts`, `src/test/fakeSupabase.ts`

**Interfaces:**

- Consumes: `SupabaseClient` from `@supabase/supabase-js`.
- Produces:
  - `type SavedPlace = { id: string; name: string; latitude: number; longitude: number; note: string | null; created_at: string }`
  - `ensureSession(client: SupabaseClient): Promise<void>` signs in anonymously only when `auth.getSession()` has no session.
  - `listPlaces(client): Promise<SavedPlace[]>` sorted by `created_at` ascending.
  - `addPlace(client, place: { name: string; latitude: number; longitude: number }): Promise<SavedPlace>`
  - `updatePlace(client, id: string, changes: { name?: string; note?: string | null }): Promise<SavedPlace>`
  - `removePlace(client, id: string): Promise<void>`
  - `fakeSupabase(result: { data: unknown; error: { message: string } | null })` returns a fake client: `from()` and every query method return the same object, which records each call and resolves to `result` when awaited.

- [ ] **Step 1:** `npm i @supabase/supabase-js`, then `git switch -c feature/places` from an updated `develop`.
- [ ] **Step 2:** Write the failing tests:
  - `ensureSession` calls `signInAnonymously` when there is no session, and does not call it when a session exists.
  - `listPlaces` calls `from('saved_places').select('*').order('created_at', { ascending: true })` and returns the rows.
  - `addPlace` calls `insert` with the three fields and `.select().single()`, and returns the new row. It never sends `owner` (the database sets it).
  - `updatePlace` calls `update(changes).eq('id', id).select().single()`.
  - `removePlace` calls `delete().eq('id', id)`.
  - Each write rejects with `Error('new row violates row-level security policy')` when the fake returns that error.
- [ ] **Step 3:** Run `npm test`. Expected: FAIL.
- [ ] **Step 4:** Implement `src/places.ts`. Each function throws `new Error(error.message)` when Supabase returns an error.
- [ ] **Step 5:** Run `npm run test:coverage`. Expected: PASS, both modules at or above 80%.
- [ ] **Step 6:** Commit, push, PR into `develop`, merge when green.

### Task 7: The page

**Files:**

- Create: `src/supabase.ts`, `index.html` (replace the template), `src/main.ts` (replace), `src/style.css` (replace)
- Delete: template files that are not used (`counter.ts`, the `.svg` assets)

**Interfaces:**

- Consumes: everything from Tasks 4 and 6, and `DEFAULT_TOWN`.
- Produces: `getSupabase(): SupabaseClient | null` returns `null` when `import.meta.env.VITE_SUPABASE_URL` or `VITE_SUPABASE_ANON_KEY` is empty.

- [ ] **Step 1:** `git switch -c feature/page`. Claude gives the page code to paste: unit toggle, search box, results list with "Save", one card per saved town (or the Montagu card when the list is empty), rename and note editing, and "Remove".
- [ ] **Step 2:** JM creates `.env.local` with the **staging** URL and public key (Supabase → Project Settings → API). Claude does not read this file.
- [ ] **Step 3:** Run `npm run dev` and check by hand:
  - The page shows Montagu weather.
  - Search "Paarl", save it, rename it, add a note, reload: the changes stay.
  - Remove it: the Montagu card comes back.
  - Toggle °F: the numbers change.
- [ ] **Step 4:** Rename `.env.local` for a moment and reload. Expected: Montagu weather still shows, and the message "Saved places are not available" appears. Put the file back.
- [ ] **Step 5:** Run the full check list from Task 1 Step 5 plus `npm run test:coverage`. Commit, push, PR into `develop`, merge when green.

### Task 8: Environments, Pages and deploy

**Files:**

- Create: `.github/workflows/deploy.yml`

- [ ] **Step 1:** In GitHub, open **Settings → Environments**. Create `staging` (deployment branch: `develop` only) and `production` (deployment branch: `main` only). In each, add the variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from the matching Supabase project.
- [ ] **Step 2:** `git switch -c feature/deploy`. Write `.github/workflows/deploy.yml`:
  ```yaml
  name: Deploy
  on:
    push:
      branches: [main, develop]
  concurrency:
    group: deploy-${{ github.ref_name }}
    cancel-in-progress: false
  jobs:
    ci:
      uses: ./.github/workflows/ci.yml
    publish:
      needs: ci
      runs-on: ubuntu-latest
      environment: ${{ github.ref_name == 'main' && 'production' || 'staging' }}
      permissions:
        contents: write # push to the gh-pages branch
      steps:
        - uses: actions/checkout@v5
        - uses: actions/setup-node@v5
          with:
            node-version: 24
            cache: npm
        - run: npm ci
        - name: Build
          run: npm run build -- --base=${{ github.ref_name == 'main' && '/weather-pipeline-demo/' || '/weather-pipeline-demo/staging/' }}
          env:
            VITE_SUPABASE_URL: ${{ vars.VITE_SUPABASE_URL }}
            VITE_SUPABASE_ANON_KEY: ${{ vars.VITE_SUPABASE_ANON_KEY }}
        - uses: peaceiris/actions-gh-pages@v4
          with:
            github_token: ${{ secrets.GITHUB_TOKEN }}
            publish_dir: ./dist
            destination_dir: ${{ github.ref_name == 'main' && '' || 'staging' }}
            keep_files: true # a main deploy must not delete /staging/
  ```
- [ ] **Step 3:** Commit, push, PR into `develop`, merge when green. Expected: the `Deploy` run on `develop` creates the `gh-pages` branch with a `staging/` folder.
- [ ] **Step 4:** Open **Settings → Pages**. Source: "Deploy from a branch", branch `gh-pages`, folder `/ (root)`.
- [ ] **Step 5:** Open `https://jmhex.github.io/weather-pipeline-demo/staging/`. Expected: the page works and saves towns to `weather-staging`.

### Task 9: Migrations in the pipeline

**Files:**

- Modify: `.github/workflows/deploy.yml` (add job `migrate`, and change `publish` to `needs: migrate`)

- [ ] **Step 1:** In each GitHub Environment, add the secrets `SUPABASE_ACCESS_TOKEN` (supabase.com → Account → Access Tokens), `SUPABASE_DB_PASSWORD` and `SUPABASE_PROJECT_REF` for the matching project.
- [ ] **Step 2:** `git switch -c feature/migrate`. Add this job between `ci` and `publish`:
  ```yaml
  migrate:
    needs: ci
    runs-on: ubuntu-latest
    environment: ${{ github.ref_name == 'main' && 'production' || 'staging' }}
    env:
      SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}
      SUPABASE_DB_PASSWORD: ${{ secrets.SUPABASE_DB_PASSWORD }}
    steps:
      - uses: actions/checkout@v5
      - uses: supabase/setup-cli@v1
        with:
          version: latest
      - run: supabase link --project-ref ${{ secrets.SUPABASE_PROJECT_REF }}
      - run: supabase db push
  ```
  Change `publish` to `needs: migrate`, so the site never goes out before its table exists.
- [ ] **Step 3:** Commit, push, PR into `develop`, merge when green. Expected: the `migrate` job on `develop` reports "Remote database is up to date" (staging already has the migration from Task 5).

### Task 10: Release to live

- [ ] **Step 1:** `gh pr create --base main --head develop --title "Release: first live version" --fill`. Wait for `checks`, then merge with `gh pr merge --merge` (keep `develop` and `main` in step).
- [ ] **Step 2:** Watch `gh run watch`. Expected: `ci` passes, then `migrate` creates `saved_places` in `weather-live`, then `publish` writes the root.
- [ ] **Step 3:** Check both sites:
  - `https://jmhex.github.io/weather-pipeline-demo/` shows Montagu, saves to `weather-live`.
  - `https://jmhex.github.io/weather-pipeline-demo/staging/` still works, saves to `weather-staging`.
- [ ] **Step 4:** In the Supabase dashboard, confirm that a town saved on staging does not appear in the live table.
- [ ] **Step 5:** Rehearse the walkthrough for Rudi: trigger list, the `checks` job, `workflow_call`, environments, `keep_files`, `concurrency`, migrations before publish, and the ruleset.
