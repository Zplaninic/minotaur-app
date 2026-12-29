# Minotaur

Climbing gym app for the climbing club Minotaur.

TypeScript monorepo (pnpm workspaces): a Fastify + Prisma + PostgreSQL
backend, a React + Vite web frontend, an Expo mobile app, and a shared
package of zod schemas.

## Requirements

- Node 26 (see `.nvmrc`)
- pnpm 12
- Docker, for the local PostgreSQL database

## Setup

```sh
pnpm install
docker compose up -d
cp apps/backend/.env.example apps/backend/.env
cp apps/mobile/.env.example apps/mobile/.env
pnpm --filter @repo/shared build
pnpm --filter @repo/enrollment build
pnpm --filter @repo/backend prisma migrate deploy
pnpm --filter @repo/backend db:seed
pnpm --filter @repo/backend user:create --org-id 1 --name <name> --surname <surname> --email <email> --role admin
```

- `docker compose up -d` starts PostgreSQL on port 5433 with two databases:
  `minotaur_dev` for the app and `minotaur_test` for the backend tests.
- `migrate deploy` creates the tables.
- `db:seed` fills the dev database with invented demo data: the org (id 1),
  two trainers, groups, children and attendance. The trainers' password is
  `DEMO_TRAINER_PASSWORD` in `apps/backend/src/cli/seed.ts`.
- `user:create` adds your own admin to that org. It asks for a password of at
  least 12 characters.
- Once routes are on the wall, `pnpm --filter @repo/backend db:seed-climbing`
  adds invented climbers who logged and commented on them. Their password is
  `DEMO_CLIMBER_PASSWORD` in `apps/backend/src/cli/seedClimbing.ts`.

Then run `pnpm dev` (below) and log in on http://localhost:5173.

The apps use the shared package through its build output, so rebuild it
after every change to `packages/shared`.

## Run

All at once: `pnpm dev` starts the database, then shared (build in watch
mode), backend, frontend, mobile, and mobile-web (the mobile app in a
browser) in a grid of panes. `pnpm dev dev` is the same; `pnpm dev prod`
uses the prod database instead (see [Another database](#another-database)).

- In iTerm: a new tab in the current window, split into the five panes.
  Stop a service with Ctrl+C in its pane.
- Elsewhere: one tmux session (`brew install tmux`) with the five panes.
  Running `pnpm dev` again reattaches; `pnpm dev:stop` stops every server.

Or one at a time:

```sh
pnpm --filter @repo/backend dev     # API on http://127.0.0.1:3000
pnpm --filter @repo/frontend dev    # web app on http://localhost:5173
pnpm --filter @repo/mobile dev      # Expo dev server
```

The mobile app in a browser, for a quick look without a phone or simulator:

```sh
pnpm --filter @repo/mobile dev:web  # http://localhost:8082
```

`pnpm dev` starts it too. The backend sends no CORS headers, so this dev
server forwards the app's `/api` requests to the backend (`metro.config.js`).
The browser build keeps the login in memory only, so reloading the page logs
out. Native behaviour (safe areas, keyboard, pickers, tap-to-call) still needs
a simulator or a phone.

### Another database

The backend uses `DATABASE_URL` from `apps/backend/.env`. A `DATABASE_URL`
set in the shell wins, and `pnpm dev` hands it to every pane. To keep real
data apart from the demo data, create a second database in the same container
and start with its URL:

```sh
docker compose exec postgres psql -U minotaur -d minotaur_dev -c "CREATE DATABASE minotaur_prod;"
export PROD_DB=postgresql://minotaur:minotaur@localhost:5433/minotaur_prod
DATABASE_URL=$PROD_DB pnpm --filter @repo/backend prisma migrate deploy
# The club's org. Another club is another org with its own admin; orgs never
# see each other's data. It prints the org's id for the next command
DATABASE_URL=$PROD_DB pnpm --filter @repo/backend org:create --name <club> --contact-name <contact> --email <email>
DATABASE_URL=$PROD_DB pnpm --filter @repo/backend user:create --org-id <id> --name <name> --surname <surname> --email <email> --role admin
pnpm dev prod
```

`pnpm dev prod` reads `DATABASE_URL_PROD` from `apps/backend/.env` and runs
in the tmux session `minotaur-prod`; stop it with
`tmux kill-session -t minotaur-prod` (`pnpm dev:stop` stops only the dev
session). The `DATABASE_URL=$PROD_DB` prefix works for every backend command.
After pulling new migrations, run `migrate deploy` with it again.

A database made before user accounts (before the migration
`20261225194115_add_users`) needs a one-off step in between, because its logins
belong to members: deploy up to that migration and copy the accounts with the
`users:migrate` command, which exists only in commit `f453989`, then deploy the
rest from the current code.

```sh
git worktree add /tmp/minotaur-users f453989
cp apps/backend/.env /tmp/minotaur-users/apps/backend/.env
cd /tmp/minotaur-users && pnpm install && pnpm --filter @repo/shared build
DATABASE_URL=$PROD_DB pnpm --filter @repo/backend prisma migrate deploy
DATABASE_URL=$PROD_DB pnpm --filter @repo/backend users:migrate
cd - && git worktree remove /tmp/minotaur-users
DATABASE_URL=$PROD_DB pnpm --filter @repo/backend prisma migrate deploy
```

## Logins

An account (a user) is separate from the club's members. A user has a role:
`climber`, `trainer` or `admin`, and may be linked to one member.

- Climbers sign up themselves with the gym's signup link
  (`/signup?code=<join code>`). Admins find the link under Settings, Signup
  link, and can replace it there; the old link then stops working. Climbers
  see the routes, who climbed them and everyone's comments, and log and
  comment themselves.
- Everyone removes their own climbs and comments; trainers and admins also
  remove anyone's comments.
- Admins add trainers and admins under Settings, Team, and link climbers to
  members, set temporary passwords and remove accounts under Settings,
  Climbers. There is no email, so a forgotten password is reset by an admin.

The same is possible with backend commands, which ask for the password
without showing it:

```sh
# A user without a member, e.g. the first admin
pnpm --filter @repo/backend user:create --org-id 1 --name <name> --surname <surname> --email <email> --role admin
# An account for an existing member (uses the member's email)
pnpm --filter @repo/backend user:create --member-id <id> --role trainer
pnpm --filter @repo/backend user:set-password --user-id <id>
pnpm --filter @repo/backend user:set-role --user-id <id> --role <climber|trainer|admin>
```

Each package also has `typecheck`, `lint`, and `test`:

```sh
pnpm --filter @repo/<package> test
```

Backend tests run in parallel, each worker on its own copy of the separate
`minotaur_test` database (`minotaur_test_1` and up, recreated every run), and need
Docker running.

## Security

How to report a vulnerability: [SECURITY.md](SECURITY.md).

## License

The code is released under the [MIT License](LICENSE).

The Minotaur and SPK Minotaur names, logos, and visual identity are not
covered by that license, including the logo files in earlier commits of this
repository. They belong to the club and may not be used without its written
permission. The logo files in `apps/frontend/src/assets/` and
`apps/mobile/assets/` are neutral placeholders; if you fork this project,
replace them with your own.
