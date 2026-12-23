# Management Frontend

Demo UI for the [Student Management System](../backend/). Next.js 16 (App Router) · TypeScript ·
React 19 · Chakra UI v3.

Its purpose is to make the finished backend demonstrable: sit down, log in as each of the five roles
in turn, and walk the use cases end to end in a browser. See
[`docs/UI-UX/01-frontend-strategy.md`](../../docs/UI-UX/01-frontend-strategy.md) for the full strategy
— stack rationale, screen map, error handling, and the demo script.

## Running it

From the repository root run

```bash
task setup
task dev
```

Then open <http://localhost:3001>. The login page lists the seeded demo accounts live.

`BACKEND_ORIGIN` sets the Spring origin for server-side requests. It defaults to `http://localhost:8080`. Serve production over HTTPS for the Secure session cookie.

## Rendering and sessions

Server Components read `GET /api/v1/auth/me` with the HttpOnly `JSESSIONID` cookie. Spring provides the username, role and password-change requirement. A missing session redirects to `/login`. A temporary password restricts navigation to `/change-password`.

Pages load uncached data from Spring. Search, selection and pagination use URL parameters. Server Actions submit changes, return field errors and revalidate affected routes. The command palette and dialog pickers use authenticated GET handlers under `/lookup`. Only recent records use per-user session storage.

## Business keys, not ids

No screen here holds a numeric id. A student is a `studentCode`, a book an `isbn`, a course a
`courseCode` — that is what the API accepts and what it returns. The one exception is the staff
account `id` on `/staff-accounts`, which addresses an `identity` record that has no business key of
its own; it comes from the listing and is never typed.

## Layout

- `src/app` contains server pages, interactive views and lookup handlers.
- `src/lib/api` contains typed endpoints, the server transport and browser lookup functions.
- `src/lib/auth` resolves sessions and defines permissions.
- `src/lib/actions` contains the mutation entry points.
- `src/components` contains reusable Chakra UI components.

## What each role sees

|                          | Students                                                           | Books                       | Courses                                     | Enrollments                           |
| ------------------------ | ------------------------------------------------------------------ | --------------------------- | ------------------------------------------- | ------------------------------------- |
| **Registrar**            | roll + CRUD; a student shows their enrolled courses                | —                           | catalogue; a course shows its roster        | look up by student code; enroll / end |
| **Librarian**            | roll with search + pagination; a student shows their books on loan | full CRUD, assign / release | —                                           | —                                     |
| **Course Administrator** | no tab — reached only through a roster                             | —                           | catalogue + CRUD; a course shows its roster | course → roster → student profile     |
| **Student**              | own record, shown directly                                         | own books                   | enrolled courses only                       | —                                     |
| **System Administrator** | —                                                                  | —                           | —                                           | — (staff accounts only)               |

The sidebar is rendered from the same list the route guards consult, so what a role can see and
what it can reach never drift apart. The server enforces all of it independently.

## Checks

```bash
npm run typecheck   # tsc --noEmit
npm run build       # production build
```

Run `npm run test:e2e` from `apps/frontend` against a running demo instance with a disposable database. The suite creates records and revokes its own test session. Set `BACKEND_ORIGIN` for the pagination fixture if Spring runs on a different origin. The Playwright commands default to `http://localhost:3001`. Set `PLAYWRIGHT_BASE_URL` to test another origin, such as `http://localhost:3000` for `npm start`.

`npm run lint` is currently dead — `next lint` was removed in Next.js 16 and this project has no
ESLint config or dependency. `npm run typecheck` and `npm run build` are the real gates.

## Design system

The UI implements [`docs/UI-UX/02-Japanese-Zen-Design.md`](../../docs/UI-UX/02-Japanese-Zen-Design.md)
through Chakra tokens and recipes in `src/theme/system.ts` — there is still no stylesheet of our
own. Geist (self-hosted via the `geist` package), Lucide for icons, and Framer Motion for the small
amount of motion §8 permits. `docs/UI-UX/01-frontend-strategy.md` §7.6 explains the four
non-obvious constraints before you edit the theme.
