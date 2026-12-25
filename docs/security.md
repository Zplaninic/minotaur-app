# Security

What protects the app, and what still has to be checked before it goes live.

## In place

- **Permissions.** Every rule lives in `defineAbilityFor`
  (`packages/shared/src/auth/abilities.ts`). Every backend route checks one
  before it reads the request; only `POST /auth/login` and `POST /auth/signup`
  are open.
- **Clubs (orgs) never see each other.** Services look records up by the
  caller's org, so another club's ids answer 404. `orgIsolation.test.ts`
  covers members, groups, attendance, subscriptions, enrollments, routes,
  team, climbers and the signup link.
- **Sessions.** Random tokens, stored hashed. The role is read from the
  database on every request, so a role change applies at once. Archiving a
  user or setting their password ends their sessions.
- **Cookies.** `httpOnly`, `SameSite=Lax`, `Secure` in production. A write
  with the session cookie must come from `WEB_ORIGIN`.
- **Requests.** Every body, query and parameter is parsed with zod; unknown
  fields such as `role` or `orgId` are dropped. No raw SQL.
- **Route photos.** Must be a JPEG within the size limit; stored under a
  random name; served as `image/jpeg` with `nosniff`.
- **Rate limits.** Login: 5 per minute per IP. Signup: 50 per hour per IP.
- **Signup link.** Signup needs the org's join code: 8 random characters
  from 31, about 850 billion possible codes, so it cannot be guessed within
  the signup limit. A wrong code and an email that already has an account
  get the same answer. Anyone who has the link or the QR code can sign up,
  and only as a climber; a new code turns the old link off.

## Before going live

- **Production settings.**
  - `NODE_ENV=production`, so the session cookie is `Secure`.
  - Serve over HTTPS only.
  - `WEB_ORIGIN` is the real web address.
  - `TRUST_PROXY=true` only when a reverse proxy sits in front of the
    backend, never without one.
  - The database is not reachable from the internet.
- **Backups.** The database and `UPLOAD_DIR` (route photos), with a restore
  tried at least once.
- **Rate limits across restarts and servers.** The limits are kept in memory:
  a restart clears them, and two backend processes count separately. With
  more than one process, move them to a shared store such as Redis.
- **Load.** Not tested under heavy traffic or a flood of requests. Put the
  proxy or hosting provider's request limits in front of the backend.
- **Dependencies.** Run `pnpm audit` before each release, or turn on
  Dependabot alerts in GitHub, and update what it reports.

## Open question

- **Signup emails are not verified.** Anyone with the signup link can sign up
  with any email. Someone could take a member's or future trainer's email
  first. A climber account itself only sees routes, who climbed them and
  comments, and adds its own climbs and comments. Admins
  see a warning before linking a climber to a member or adding them to the
  team. The fix is a confirmation email, which needs an email provider.
