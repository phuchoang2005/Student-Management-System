# Frontend Strategy — Demo UI

UI-UX Documentation — Part 1 of 1.

A build strategy for a **demo-grade frontend** over the completed backend in [`apps/backend/`](../../apps/backend/). It introduces no new business rules: every screen below maps onto a use case already specified in [BA-docs/use-cases.md](../BA-docs/use-cases.md) and an endpoint already implemented and covered by tests.

Unlike [SA-docs/api-specification.md](../SA-docs/api-specification.md), which was hand-authored _before_ any backend existed, this document is derived **from the shipped source**. Where the running code and the specification differ, the code is treated as authoritative and the difference is called out explicitly (§4).

---

## 1. Purpose and scope

### 1.1 Why a frontend at all

The backend is feature-complete — RBAC and the must-change-password gate enforced and integration-tested. None of that is _visible_. The purpose of this frontend is to make the finished system demonstrable: a person sits down, logs in as each of the 5 roles in turn, and walks the use cases end to end in a browser.

That is the whole goal. It is **not** a production UI, and the strategy below trades polish for coverage deliberately.

### 1.2 In scope

- All 5 roles: `REGISTRAR`, `LIBRARIAN`, `COURSE_ADMINISTRATOR`, `STUDENT`, `SYSTEM_ADMINISTRATOR`.
- Every implemented endpoint reachable from some screen (§3 is the full inventory).
- The three cross-cutting behaviours that are the most interesting things this backend does: **per-resource role-based access control**, the **forced initial password change**, and the fact that **no screen ever holds a database id**.
- An end-to-end demo script (§11) that ties the five modules into one narrative.

### 1.3 Out of scope

Named explicitly so their absence reads as a decision, not an oversight:

| Excluded                         | Why                                                                                                                                                              |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Production deployment            | The demo runs on `next dev`.                                                                                                                                     |
| i18n, formal accessibility audit | Not on the demo path — though Chakra's primitives carry keyboard and ARIA behaviour by default, and every table row that acts as a link is keyboard-activatable. |
| Optimistic-locking UI (PM-012)   | The backend implements it, but no endpoint surfaces a version token to the client.                                                                               |

---

## 2. Stack

### 2.1 The choice

| Layer         | Choice                                                  |
| ------------- | ------------------------------------------------------- |
| Framework     | Next.js 16, App Router                                  |
| Language      | TypeScript 5.9 (strict)                                 |
| UI            | React 19 + Chakra UI v3                                 |
| Styling       | Emotion (via Chakra) + an SSR style registry — §7.5     |
| Theming       | `next-themes`, `attribute="class"`, following the OS    |
| Data fetching | Native `fetch`, wrapped once in `src/lib/api/client.ts` |
| State         | Server session, URL parameters and local React state    |

### 2.2 Why TypeScript, and why a component library

Both are reversals of an earlier version of this document, which specified plain JavaScript and no UI kit. What changed:

**TypeScript** earns its place because of §2.4: this API is addressed entirely by business keys, and the single most valuable compile-time guarantee here is that a `studentCode` is never confused with an id, or a `courseCode` with an ISBN. `src/lib/api/types.ts` transcribes the response DTOs, and the absence of an `id` field on those types is what makes "the UI cannot use a database id" a fact the compiler checks rather than a convention a reviewer has to spot.

**Chakra UI** earns its place because the screens are no longer just tables and forms. The role rework gave several screens _two_ shapes (`/students` renders a profile for a Student and a searchable roll for staff; `/enrollments` is a code lookup for a Registrar and a drill-down for a Course Administrator), and every detail screen now composes a record card with one or two independently paged related tables. Hand-rolling dialogs, focus management, and a coherent light/dark palette across that surface is more work than adopting primitives that already have them — the earlier argument ("roughly a dozen components, none of them novel") stopped being true.

### 2.3 Data and state

Server Components load page data. Server Actions submit writes. Local React state manages dialogs, form inputs and interactive controls. Route parameters preserve searches and selected records.

### 2.4 Business keys, not ids

The single rule that shapes the API layer: **no screen holds a numeric id**. A student is a `studentCode`, a book an `isbn`, a course a `courseCode`. That is what every endpoint accepts and what every response returns (api-specification.md §5 decision #9).

The one exception is the staff-account `id` on `/staff-accounts`, which addresses an `identity` record with no business key of its own — a username can be renamed, an id cannot. It comes from the listing and is never typed by a human.

This is verifiable rather than aspirational: `grep -rn "studentId\|ownerId" apps/frontend/src` returns nothing outside comments.

---

## 3. Integration contract

Derived from the controllers in `apps/backend/src/main/java/org/phuchoang/management/*/web/`. Roles come from `shared/security/SecurityConfig.java`.

**Base path:** `/api/v1`. **Auth:** session cookie (`JSESSIONID`).

### 3.1 Identity — `identity/web/`

| Method   | Path                          | Roles                  | Request                                             | Response                                                       |
| -------- | ----------------------------- | ---------------------- | --------------------------------------------------- | -------------------------------------------------------------- |
| GET      | /auth/me                      | any authenticated      | —                                                   | 200 {username, role, mustChangePassword}                       |
| `POST`   | `/auth/login`                 | public                 | `{username, password}`                              | `200 {role, mustChangePassword}` · `401 Error`                 |
| `POST`   | `/auth/password`              | any authenticated      | `{currentPassword, newPassword, retypeNewPassword}` | `200` (no body)                                                |
| `GET`    | `/auth/demo-accounts`         | public                 | —                                                   | `200 [{role, username, password}]`                             |
| `GET`    | `/staff-accounts?page&size`   | `SYSTEM_ADMINISTRATOR` | —                                                   | `200 PageResponse<StaffAccountSummary>`                        |
| `POST`   | `/staff-accounts`             | `SYSTEM_ADMINISTRATOR` | `{username, role}`                                  | `201 {username, role, initialPassword}`                        |
| `PATCH`  | `/staff-accounts/{id}/status` | `SYSTEM_ADMINISTRATOR` | `{enabled}`                                         | `200 {username, enabled}`                                      |
| `GET`    | `/sessions`                   | `SYSTEM_ADMINISTRATOR` | —                                                   | `200 ActiveSession[]` — **a bare array, not a `PageResponse`** |
| `DELETE` | `/sessions/{handle}`          | `SYSTEM_ADMINISTRATOR` | —                                                   | `204` · `400` own session · `404` gone                         |

`role` on staff creation must be one of `REGISTRAR`, `LIBRARIAN`, `COURSE_ADMINISTRATOR`.

`ActiveSession` is `{handle, username, role, lastRequest, current}`. Three things to build against:

- **`handle` is a digest, not a session id.** The API never emits a session identifier — one is a
  replayable credential. Treat the handle as an opaque address and never display it as if it
  identified the user.
- **`/sessions` is the one list endpoint with no `PageResponse`.** The source is an in-memory
  snapshot rendered directly by the sessions page.
- **Revocation is deferred.** `204` means the session is flagged; its holder is turned away on their
  _next_ request. Do not tell the user the person has been signed out — tell them the session has
  been ended.

### 3.2 Student — `student/web/StudentController.java`

| Method   | Path                                | Roles                                                        | Request                                                  | Response                                                                         |
| -------- | ----------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `GET`    | `/students?query&page&size`         | `REGISTRAR`, `LIBRARIAN`, `COURSE_ADMINISTRATOR`, `STUDENT`¹ | —                                                        | `200 PageResponse<StudentSummary>`                                               |
| `GET`    | `/students/{code}`                  | same                                                         | —                                                        | `200 StudentDetail`                                                              |
| `GET`    | `/students/{code}/initial-password` | `REGISTRAR`                                                  | —                                                        | `200 {username, initialPassword}` · `404` once changed                           |
| `POST`   | `/students`                         | `REGISTRAR`                                                  | `{studentCode, firstName, lastName, email, dateOfBirth}` | `201 StudentRegistration` (**includes `username` + one-time `initialPassword`**) |
| `PUT`    | `/students/{code}`                  | `REGISTRAR`                                                  | `{firstName, lastName, email, dateOfBirth}`              | `200 StudentResponse`                                                            |
| `DELETE` | `/students/{code}`                  | `REGISTRAR`                                                  | —                                                        | `204`                                                                            |

`StudentSummary` = `{studentCode, firstName, lastName, email}`.
`StudentDetail` = summary + `{dateOfBirth, createdAt, updatedAt}` — **no `books`/`courses` fields**; see §4.4.

¹ `COURSE_ADMINISTRATOR` holds the grant for click-through from a course roster only, and gets no Students nav item (§5).

### 3.3 Book — `book/web/BookController.java`

| Method   | Path                                      | Roles                  | Request                                                    | Response                                                  |
| -------- | ----------------------------------------- | ---------------------- | ---------------------------------------------------------- | --------------------------------------------------------- |
| `GET`    | `/books?query&ownerStudentCode&page&size` | `LIBRARIAN`, `STUDENT` | —                                                          | `200 PageResponse<BookSummary>`                           |
| `GET`    | `/books/{isbn}`                           | `LIBRARIAN`, `STUDENT` | —                                                          | `200 BookDetail`                                          |
| `POST`   | `/books`                                  | `LIBRARIAN`            | `{isbn, title, author, publishedDate?, ownerStudentCode?}` | `201 BookResponse`                                        |
| `PATCH`  | `/books/{isbn}/owner`                     | `LIBRARIAN`            | `{studentCode}`                                            | `200 BookResponse`                                        |
| `DELETE` | `/books/{isbn}/owner`                     | `LIBRARIAN`            | —                                                          | `200 BookResponse` (idempotent, `ownerStudentCode: null`) |
| `DELETE` | `/books/{isbn}`                           | `LIBRARIAN`            | —                                                          | `204`                                                     |

`ownerStudentCode` is a **student code**, never a numeric id. `BookDetail.owner` is `null` when unowned, otherwise `{studentCode, firstName, lastName, email}`.

### 3.4 Course — `course/web/CourseController.java`

| Method   | Path                       | Roles                                          | Request                                     | Response                          |
| -------- | -------------------------- | ---------------------------------------------- | ------------------------------------------- | --------------------------------- |
| `GET`    | `/courses?query&page&size` | `REGISTRAR`, `COURSE_ADMINISTRATOR`, `STUDENT` | —                                           | `200 PageResponse<CourseSummary>` |
| `GET`    | `/courses/{code}`          | same                                           | —                                           | `200 CourseDetail`                |
| `POST`   | `/courses`                 | `COURSE_ADMINISTRATOR`                         | `{courseCode, name, description?, credits}` | `201 CourseResponse`              |
| `PUT`    | `/courses/{code}`          | `COURSE_ADMINISTRATOR`                         | `{name, description?, credits}`             | `200 CourseResponse`              |
| `DELETE` | `/courses/{code}`          | `COURSE_ADMINISTRATOR`                         | —                                           | `204`                             |

`courseCode` is immutable — `PUT` does not accept it. `CourseDetail` has **no `roster` field**; see §4.4.

`CourseSummary` and `CourseDetail` both carry `enrolledCount`. `CourseResponse` (create/update) does
not — after a create the count is trivially `0`, and after an update it is unchanged, so a form that
needs the new value should refetch rather than read it off the write response.

### 3.5 Enrollment — `enrollment/web/EnrollmentController.java`

| Method   | Path                                             | Roles                               | Request                        | Response                                                    |
| -------- | ------------------------------------------------ | ----------------------------------- | ------------------------------ | ----------------------------------------------------------- |
| `GET`    | `/enrollments?studentCode\|courseCode&page&size` | `REGISTRAR`, `COURSE_ADMINISTRATOR` | —                              | `200 PageResponse<EnrollmentDetail>`                        |
| `POST`   | `/enrollments`                                   | `REGISTRAR`                         | `{studentCode, courseCode}`    | `201 {studentCode, courseCode, enrolledAt}`                 |
| `GET`    | `/enrollments/{studentCode}/{courseCode}`        | `REGISTRAR`, `COURSE_ADMINISTRATOR` | —                              | `200 {student, course, enrolledAt}`                         |
| `DELETE` | `/enrollments/{studentCode}/{courseCode}`        | `REGISTRAR`                         | —                              | `204`                                                       |
| `POST`   | `/enrollments/batch`                             | `REGISTRAR`                         | `{studentCode, courseCodes[]}` | `200 {studentCode, requested, enrolled, failed, results[]}` |

**The batch endpoint answers `200` even when courses were rejected** — check `enrolled`/`failed`, not
the status code. Each `results[]` entry is `{courseCode, status, enrolledAt?, message?}` where
`status` is `ENROLLED`, `UNKNOWN_COURSE`, `ALREADY_ENROLLED`, or `INVALID_COURSE_CODE`. Only an
unknown _student_ is a `400`, because it makes every course unanswerable.

Two consequences for the UI. The courses reported `ENROLLED` are already committed and are not undone
by a later rejection, so the summary can be trusted and the list refetched immediately. And
`requested` counts _distinct_ courses — a repeated code is collapsed — so it can be below the number
the user selected.

Keyed by the **student code + course code pair**. The list endpoint requires **exactly one** filter — neither or both is a `400`, which is deliberate: with neither it would enumerate every enrollment in the system, and with both the answer is the single enrollment the item endpoint already addresses.

Both filter directions return the same row shape, which is what lets one screen render "this student's courses" and another "this course's roster" off one response.

### 3.6 Self-service — `me/web/MeController.java`

| Method | Path                    | Roles     | Request | Response                                                     |
| ------ | ----------------------- | --------- | ------- | ------------------------------------------------------------ |
| `GET`  | `/me/profile`           | `STUDENT` | —       | `200 {studentCode, firstName, lastName, email, dateOfBirth}` |
| `GET`  | `/me/courses?page&size` | `STUDENT` | —       | `200 PageResponse<CourseSummary>`                            |
| `GET`  | `/me/books?page&size`   | `STUDENT` | —       | `200 PageResponse<BookSummary>`                              |

`/me/profile` is the **only** way a Student learns their own `studentCode`: the login response carries just `{role, mustChangePassword}`, and the session endpoint omits student codes. Every `/me` endpoint is scoped by the session principal, never by anything the caller supplies.

### 3.7 Shared envelopes

```jsonc
// PageResponse<T>
{ "page": 0, "size": 20, "totalElements": 42, "totalPages": 3, "content": [ /* T */ ] }

// Error — every non-2xx except 400-with-field-errors
{ "timestamp": "...", "status": 409, "error": "Conflict", "message": "...", "path": "/api/v1/students" }

// ValidationError — 400
{ "timestamp": "...", "status": 400, "error": "Bad Request", "message": "Validation failed",
  "path": "...", "errors": [ { "field": "email", "message": "must be a well-formed email address" } ] }
```

`page` is 0-based (default `0`); `size` defaults to `20` and is capped at `100`. Out-of-range `page` → `200` with empty `content`.

---

## 4. Session and data boundaries

### 4.1 Transport

Next.js sends requests directly to `BACKEND_ORIGIN` and forwards only the Spring session cookie. The login action copies the new session identifier into an HttpOnly cookie. Browser lookups use same-origin GET handlers under `/lookup`.

### 4.2 Authorization

The protected layout, pages and actions check the current Spring principal using `GET /api/v1/auth/me`. This endpoint remains available during a forced password change. Anonymous users go to `/login`, forced sessions go to `/change-password`, and users lacking a capability see Forbidden. Spring enforces every resource permission independently.

### 4.3 Logout

The logout action calls Spring's `/logout` and clears the browser cookie even when the backend cannot be reached. Recent records are stored per username and cleared on sign-out.

### 4.4 Related data is never embedded

`GET /students/{code}` returns the student record alone; `GET /courses/{code}` returns the course record alone. A student's books, a student's courses, and a course's roster are each their own paged endpoint.

This is not an omission to work around — it is the point. Each collection carries its own authorization: a Librarian opening a student profile receives that student's **books** and not their course list, a Course Administrator receives their **courses** and not their books, and a Student opening a course receives no roster at all. An embedded array could not express that, and could not be paged either.

**Resolution:** every detail screen composes the record card with whichever related table its role is entitled to (§6). The role check is `permissions.ts`, and the server enforces the same split independently.

---

## 5. Role capability matrix

The single source for nav rendering and button gating. Mirrors `SecurityConfig.filterChain`.

| Capability                  | REGISTRAR | LIBRARIAN | COURSE_ADMIN | STUDENT | SYSADMIN |
| --------------------------- | :-------: | :-------: | :----------: | :-----: | :------: |
| `students:read`             |    ✅     |    ✅     |     ✅¹      |   ✅²   |    ❌    |
| `students:write`            |    ✅     |    ❌     |      ❌      |   ❌    |    ❌    |
| `students:initial-password` |    ✅     |    ❌     |      ❌      |   ❌    |    ❌    |
| `books:read`                |    ❌     |    ✅     |      ❌      |   ✅²   |    ❌    |
| `books:write`               |    ❌     |    ✅     |      ❌      |   ❌    |    ❌    |
| `courses:read`              |    ✅     |    ❌     |      ✅      |   ✅    |    ❌    |
| `courses:write`             |    ❌     |    ❌     |      ✅      |   ❌    |    ❌    |
| `enrollments:read`          |    ✅     |    ❌     |      ✅      |   ❌    |    ❌    |
| `enrollments:write`         |    ✅     |    ❌     |      ❌      |   ❌    |    ❌    |
| `me:read`                   |    ❌     |    ❌     |      ❌      |   ✅    |    ❌    |
| `staff:manage`              |    ❌     |    ❌     |      ❌      |   ❌    |    ✅    |
| `sessions:manage`           |    ❌     |    ❌     |      ❌      |   ❌    |   ✅³    |
| `password:change`           |    ✅     |    ✅     |      ✅      |   ✅    |    ✅    |

¹ **Held, but not a destination.** Course Admin needs `students:read` to open a profile from a course roster, and gets no Students nav item. This is the one case where capability and navigation deliberately differ — which is why `NAV_ITEMS` carries an explicit role list rather than deriving visibility from a capability. A capability-driven nav cannot express "reachable, but not somewhere you browse to".

² Transparently scoped server-side to the caller's own records — a Student searching students gets 0 or 1 rows, and another student's detail returns `403`. **The UI needs no special-casing for this**; it is the server's job and it already does it. The Student screens use `/me/*` anyway, which is scoped by session rather than by a code.

³ Covers every session, not only staff ones — a Student's session is as endable as a Registrar's. The admin's own session is the one exception, and it is refused server-side as well as disabled in the UI: ending it from this screen is indistinguishable from the feature breaking, and signing out already does it deliberately.

**`SYSTEM_ADMINISTRATOR` is still denied every domain read**, so its nav shows three items: Staff Accounts, Active Sessions, and Change Password — the RBAC allow-list made visible. `sessions:manage` does not weaken that statement: the sessions screen reports who is signed in and reveals no student, book, course, or enrollment.

---

## 6. Screen map

| Route              | Visible to                         | Behaviour, per role                                                                                                                                                                                                                                                                                |
| ------------------ | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/login`           | public                             | `POST /auth/login`, beside a **role board** built from `GET /auth/demo-accounts` and `navItemsFor()`: each role states the work it does and previews its actual sidebar. Absent when demo accounts are disabled, leaving the form alone. UC-21                                                     |
| `/home`            | any                                | Where every role now lands (`landingRoute` returns it for all five). The role's remit, its sections with a line each, and the records opened this session (`lib/recent.ts`, `sessionStorage`). **Not a metrics dashboard** — this API exposes no aggregates, so there is no honest number to show. |
| `/account`         | any                                | Who you are signed in as, and links to change password / sign out.                                                                                                                                                                                                                                 |
| `/change-password` | any (forced)                       | `POST /auth/password`. The one route the must-change gate allows. UC-22                                                                                                                                                                                                                            |
| `/students`        | Registrar, Librarian, Student      | **Student:** `GET /me/profile` rendered as a card — no list, no search. **Registrar / Librarian:** search + table + pagination over `GET /students`; Registrar also gets register / edit / delete. UC-1, 2, 3, 13, 16                                                                              |
| `/students/[code]` | Registrar, Librarian, Course Admin | Record card, plus: **Librarian** → books on loan (`GET /books?ownerStudentCode=`); **Registrar / Course Admin** → enrolled courses (`GET /enrollments?studentCode=`), each row linking to the course. Registrar also gets the initial-password reveal. UC-17, 23                                   |
| `/books`           | Librarian, Student                 | **Student:** `GET /me/books`. **Librarian:** search + table + add / delete. UC-4, 7, 14, 16                                                                                                                                                                                                        |
| `/books/[isbn]`    | Librarian, Student                 | Record card; Librarian additionally gets assign (by student code) and release. UC-5, 6, 18                                                                                                                                                                                                         |
| `/courses`         | Registrar, Course Admin, Student   | **Student:** `GET /me/courses` — enrolled only. **Registrar:** read-only catalogue. **Course Admin:** catalogue + create / edit / delete. Every variant shows a **Students** column (`enrolledCount`) — a count, never the roster. UC-8, 9, 10, 15, 16                                             |
| `/courses/[code]`  | Registrar, Course Admin, Student   | Record card, including **Students enrolled**; **Registrar / Course Admin** additionally get the roster itself (`GET /enrollments?courseCode=`), each row linking to that student. The count is on everyone's card, the roster only on theirs. UC-19                                                |
| `/enrollments`     | Registrar, Course Admin            | **Registrar:** find a student with `StudentPicker` → their courses → end, or open a course picker and enroll into several at once, with a per-course summary of what succeeded. **Course Admin:** course list → a course → its roster → a student's profile. UC-11, 12, 20, 26                     |
| `/staff-accounts`  | SysAdmin                           | List, create, deactivate / reactivate. UC-24, 25                                                                                                                                                                                                                                                   |
| `/sessions`        | SysAdmin                           | Who is signed in, newest activity first, and ending one. Not paged — the source is an in-memory snapshot with no stable ordering. The admin's own row is marked and its End button disabled. UC-27, 28                                                                                             |

**Coverage: all 28 use cases.** `/home` and `/account` carry no use case of their own — they are
navigation, not behaviour. Several UCs (search + detail, create + update + delete) share one screen, and UC-16 is spread across the Student's three tabs rather than living on a page of its own.

### 6.1 Screen anatomy

Three layouts cover every screen:

**List screen** — search input (debounced 300ms) → `DataTable` → `Pagination`. A "New…" button in the header for roles with write access; row actions gated by capability. Rows are clickable _and_ keyboard-activatable, because every drill-down in this app is a row click.

**Detail screen** — a `RecordCard` definition list, plus zero, one, or two related tables chosen by role (§4.4).

**Action screen** (`/enrollments` for a Registrar, `/staff-accounts`) — a small form driving a list, because the work starts with choosing a record rather than browsing.

### 6.2 Finding a record

Two components exist because a business key is precise and unmemorable at the same time, and the
first build assumed staff would arrive already holding one:

**`StudentPicker`** — search by code, name, or email over the existing `GET /students?query=`.
It replaced the "Student code" text field and **Look up** button on `/enrollments`, which did
nothing at all until someone typed a code exactly, from memory. Reused for book ownership.

**`CommandPalette`** (⌘K, with a labelled trigger in the rail) — searches students, courses, and
books at once, gated per kind by `can()` so it queries only what the signed-in role may read, and
jumps to the record. Justified by this system specifically: everything is addressed by a readable
key, so "I have a code, take me to it" is the natural motion.

### 6.3 Responsive behaviour

The first build had no breakpoints at all. There is one, `md` (768px):

- **Rail** — a fixed 15rem column above `md`; a drawer behind a topbar trigger below it. Both render
  the same `RailContent`, so they cannot drift.
- **Tables** — the ledger above `md`; below it each row is re-laid out as a stacked record, driven by
  the `priority` field on the same `Column` definition (`primary`/`secondary` lead, `actions` go to
  the foot). There is no second column definition to maintain.
- **Content column** — capped at 1100px and centred rather than pinned left, so a four-column table
  stops sitting in the left half of a wide display with its last column flung at the far edge.

---

## 7. Project structure and cross-cutting patterns

### 7.1 API client

`lib/api/client.ts` is server-only. It disables shared caching and normalizes empty responses and validation errors. `lib/api/lookup.ts` serves interactive searches through narrowly scoped GET handlers.

### 7.2 Endpoints and types

`lib/api/endpoints.ts` and `types.ts` define the Spring contract. Actions in `lib/actions` check permissions and return serializable success or failure results. Successful writes revalidate affected routes.

### 7.3 Auth

`lib/auth/session.ts` deduplicates principal reads within one render. The standalone change-password page allows forced sessions. The app layout passes the principal's public fields to the shell.

### 7.4 Hooks

`useRouteCursor` debounces searches and navigates between result pages. `useAsyncAction` presents pending and error state. Client fetch hooks are reserved for on-demand dialogs.

### 7.5 Styling

Chakra's default system with a `defineConfig` overlay (`theme/system.ts`) that implements [02-Japanese-Zen-Design.md](02-Japanese-Zen-Design.md) — see §7.6. `next-themes` drives light/dark from the OS, with a toggle in the topbar. Still no stylesheet of our own: the whole design system is tokens and recipes.

Chakra styles through Emotion, which has no first-class App Router support yet, so `app/emotion-registry.tsx` supplies the registry Next's CSS-in-JS guide prescribes: a cache with `compat = true` (which makes Emotion's server branch cache rules and return `null` instead of emitting a `<style>` element inline), plus `useServerInsertedHTML` to re-emit those rules into `<head>`. Without it every SSR page ships ~50 KB of `<style>` tags inside `<body>` that the client never renders — tags React has to reconcile away on hydration, and which are what a hydration mismatch elsewhere in the tree ends up being reported against. The `data-emotion` attributes it writes are load-bearing: Emotion's browser code looks up `style[data-emotion="css-global <name>"]` to adopt a node instead of duplicating it, and `createCache` scans `style[data-emotion]` to learn which rules are already in the document.

A role `Badge` in the topbar makes "who am I logged in as" readable at a glance — which matters more than it sounds during a role-switching demo. It is deliberately _not_ colour-keyed per role any more: five hues is four accents more than §5 of the Zen spec allows, and the label already says "Registrar".

### 7.6 The Zen design system

[02-Japanese-Zen-Design.md](02-Japanese-Zen-Design.md) is the visual authority; `theme/system.ts` is its implementation. Six things are worth knowing before editing either:

**One ramp re-colours everything.** Chakra derives `bg`, `fg`, `border`, and every neutral surface from `colors.gray.*`. The overlay repoints that ramp at `sumi`, a warm ink neutral whose 50 and 200 steps are the spec's `#F8F8F6` background and `#E5E5E5` border verbatim. Only `fg`, `bg.panel`, `bg.subtle` and `border` need an explicit override on top.

**The accent cannot be used for text.** The spec's `#6B8E7A` is 3.3:1 on white and fails WCAG AA. `matcha.solid` therefore resolves to the 700 step (7.3:1), and the nominal accent is reserved for fills, borders, and indicators. Do not "correct" it back to 500.

**Heavy weights are unreachable.** §4 permits 400/500/600, so `fontWeights.bold`, `.extrabold` and `.black` are all aliased to 600 rather than deleted — a recipe reaching for `bold` lands inside the spec instead of breaking.

**Every colour has one job.** `ai` means the primary action, or where you currently are. `matcha`
means a record is in a state someone is responsible for — a book on loan, a live session — and
nothing else; `ui/StatusDot.tsx` is the only way it reaches a screen, and the label beside the dot
always says the same thing in words. §5 caps the palette at one primary and one accent; the earlier
build honoured the cap by never using the accent at all, which is how the app ended up indigo and
grey.

**The type scale is a token.** `textStyles` defines the whole vocabulary — `display`, `title`,
`body`, `prose`, `meta`, `key` — and pages ask for one of those rather than reassembling
`fontSize="sm" color="fg.muted"` by hand, which is how six screens acquired six slightly different
captions.

**Motion has one vocabulary.** `components/motion/motion-config.ts` owns every duration and easing in the app, and `useZenTransition()` returns a zero-duration transition under `prefers-reduced-motion`. There are no inline `transition={{...}}` objects anywhere in `src/` — that is what keeps §8's ban on bounce, spring, rotation and zoom enforceable rather than aspirational.

Reach for these primitives before composing Chakra directly:

| Primitive                                       | For                                                                                                                                                                                                                                                       |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui/Button.tsx`                                 | Any button. Why no page passes `size="xs"`.                                                                                                                                                                                                               |
| `ui/RowAction.tsx`                              | A button inside a table row. Quiet until pointed at; `destructive` turns it red on hover, so a roll of twenty students no longer draws twenty red **Delete** buttons. Red lives on the confirm dialog, where something is actually about to be destroyed. |
| `ui/SurfaceCard.tsx`                            | The one card — a bounded object only. Not lists.                                                                                                                                                                                                          |
| `ui/EmptyState.tsx`                             | §13's icon + explanation + action.                                                                                                                                                                                                                        |
| `ui/Key.tsx`                                    | A business key. Mono, `tabular-nums`, no chip.                                                                                                                                                                                                            |
| `ui/StatusDot.tsx`                              | Record state. The only route the accent takes to the screen.                                                                                                                                                                                              |
| `ui/TableSkeleton.tsx`, `ui/RecordSkeleton.tsx` | Loading. They hold the layout, so navigation stops flashing a centred spinner and snapping.                                                                                                                                                               |
| `ui/toaster.tsx`                                | `confirmDone('Student registered')` — success only, in the words the control used. Failures stay inline in `ErrorBanner`, next to what caused them.                                                                                                       |

---

## 8. Error handling

| Status | Meaning here                                                      | UI                                                                                                                                                   |
| ------ | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `400`  | Validation, or an unresolvable business key                       | Inline under each field via `ApiError.fieldError(field)`; `ErrorBanner` for the summary                                                              |
| `401`  | Bad credentials (login), wrong current password (change password) | Inline on the form                                                                                                                                   |
| `403`  | Anonymous / wrong role / must-change                              | Resolved against the session endpoint — §4.2                                                                                                         |
| `404`  | Not found, **or** initial password already changed                | Detail pages: empty state. Initial-password: the deliberate information-hiding message, worded as "already chosen their own" rather than "not found" |
| `409`  | Duplicate code / ISBN / email / enrollment                        | `ErrorBanner` with the server's `message` verbatim — it is already user-readable                                                                     |
| `5xx`  | Unexpected                                                        | Generic banner + `console.error`                                                                                                                     |

The `409` row matters for the demo: the backend's conflict messages are specific ("Student code 'S001' is already in use."), so passing `message` straight through is both the least code and the best output.

---

## 9. Verification commands

Run `task verify`. Against a running demo instance, run `npm run test:e2e` and `npm run demo:record` from `apps/frontend`.

## 10. Demo script

The run-through that exercises all 5 roles and ties the modules into one story.

**Start:**

```bash
task setup
task dev
```

| #   | Role                                  | Action                                                                                                                                                                                                                   | Demonstrates                    |
| --- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------- |
| 1   | —                                     | Open `/login`; the seeded accounts are listed live from `GET /auth/demo-accounts`                                                                                                                                        | PM-017                          |
| 2   | `demo.registrar`                      | Register a student — the one-time `initialPassword` is shown; re-read it from the detail page                                                                                                                            | UC-1, UC-23                     |
| 3   | `demo.courseadmin`                    | Create course `CS101`                                                                                                                                                                                                    | UC-8                            |
| 4   | `demo.registrar`                      | Enrollments tab → type the **student code** → **Enroll in a course** → tick `CS101` and a second course → submit once. Note there is no id to look up anywhere, and no Books item in the nav                             | UC-26, §2.4                     |
| 4a  | `demo.registrar`                      | Submit the same picker again with `CS101` still ticked plus a new course: the new one enrolls, `CS101` comes back "already enrolled", and the summary says _1 of 2 enrolled_                                             | UC-26 partial success           |
| 4b  | `demo.registrar`                      | Courses tab → the **Students** column now reads `1` for `CS101`                                                                                                                                                          | `enrolledCount`                 |
| 5   | `demo.librarian`                      | Add a book, assign it by student code; then Students → that student → **their books on loan**. Note: no Courses, no Enrollments in the nav                                                                               | UC-4, UC-5, UC-17               |
| 6   | `demo.courseadmin`                    | Enrollments → `CS101` → **the roster** → click the student → their profile. Note there is no Students nav item — the roster is the only way in                                                                           | UC-19, UC-17, §5 ¹              |
| 7   | **the new student**                   | Log in (username = their email) → **forced** to `/change-password` → then: Students shows _their own record directly_, Courses shows only `CS101`, Books shows the assigned book, and there is no Enrollments tab at all | UC-21, UC-22, UC-16             |
| 8   | `demo.sysadmin`                       | Create a staff account (initial password shown once), then deactivate it                                                                                                                                                 | UC-24, UC-25                    |
| 9   | `demo.sysadmin`                       | Note the nav shows Staff Accounts, Active Sessions and Change Password — a domain read still returns `403`                                                                                                               | RBAC allow-list                 |
| 10  | `demo.sysadmin`                       | Active Sessions → the student from step 7 is listed, alongside the admin's own row (marked, End disabled). End the student's session                                                                                     | UC-27, UC-28                    |
| 11  | **the student**, in their own browser | Click anything: the request is refused and they land back on `/login`. Sign in again — it works, because a session was ended, not an account disabled                                                                    | UC-28, Identity.7 vs Identity.8 |

Steps 2→7 are the narrative spine: a student created by one role, given a course by a second and a book by a third, then logging in as themselves and seeing exactly their own half of each. Steps 4–6 are the per-resource RBAC in action; step 7 is both the must-change-password gate and the Student's narrowed surface. Steps 10–11 need two browsers (or one plus a private window) — the point of the pair is that ending a session is visibly _not_ the same as disabling an account.

**Reset between runs:** `task infra:reset`. Demo-account seeding is idempotent, so a restart never resets a password changed during a demo.

---

## 11. Verification checklist

Run against a live stack after implementation:

- [ ] `npm run typecheck` and `npm run build` both pass.
- [ ] Login sets `JSESSIONID` through the login action — DevTools → Application → Cookies shows it on `localhost:3001`.
- [ ] A hard refresh on any deep route keeps the session, with no flash of the login screen.
- [ ] A newly registered student is blocked on **every** route until the password is changed, and released immediately after — no re-login.
- [ ] The same holds for a staff account a SysAdmin just created: signing in lands on the bare `/change-password` form (not a spinner), and submitting it releases the session.
- [ ] A hard reload of `/change-password` and of one deep route logs **no** hydration error and no "Encountered a script tag" warning — check in a clean profile, since browser extensions produce look-alike warnings.
- [ ] View source on that reload: the `data-emotion` `<style>` tags are in `<head>` and there are none in `<body>`.
- [ ] Editing a student opens with the **date of birth already filled in**, and saving a changed name updates both the list and the detail page. (This was the reported bug: the field is on `StudentDetail`, not `StudentSummary`, and being `required` and empty it silently blocked submission.) The same holds for a course's description.
- [ ] A student's **Registered** timestamp matches the wall clock at registration, and does not move after two edits. Cross-check the column: `task infra:mysql` → `SELECT created_at FROM students;` holds UTC.
- [ ] A date of birth reads back as the date entered, not the day before.
- [ ] The batch enroll picker reports each course separately, and the ones it reports as enrolled survive a refresh.
- [ ] Ending a session from `/sessions` bounces that user to `/login` on their next action, and they can sign straight back in.
- [ ] The admin's own row on `/sessions` cannot be ended, and no value on that screen matches the `JSESSIONID` cookie.
- [ ] `JSESSIONID` **changes** across login — session-fixation protection. Capture it before and after in DevTools.
- [ ] Each role's sidebar matches §5 exactly: Registrar has no Books, Librarian has no Courses or Enrollments, Course Admin has no Students, Student has no Enrollments, SysAdmin has two items.
- [ ] Registrar `GET /api/v1/books` → `403`; Librarian `GET /api/v1/courses` → `403`; Student `GET /api/v1/enrollments?studentCode=…` → `403`.
- [ ] The Student's Students tab renders their own record with no list and no search box.
- [ ] A Librarian opening a student sees books and **no** course list; a Registrar opening the same student sees courses and **no** book list.
- [ ] A Course Administrator reaches a student profile only by clicking a course roster row.
- [ ] `GET /api/v1/enrollments` with no filter → `400`; with both filters → `400`.
- [ ] A duplicate student code surfaces the backend's `409` message in `ErrorBanner`; an invalid email surfaces the `400` `errors[]` entry inline under the email field.
- [ ] Pagination: with >20 students, page 2 loads and `totalPages` is respected.
- [ ] `grep -rn "studentId\|ownerId" apps/frontend/src` returns nothing outside comments.
- [ ] Logout clears local state and returns to `/login` even if `POST /logout` fails.

---

## 12. References

- [BA-docs/use-cases.md](../BA-docs/use-cases.md) — the 25 UCs each screen covers
- [BA-docs/user-stories.md](../BA-docs/user-stories.md) — acceptance criteria
- [SA-docs/api-specification.md](../SA-docs/api-specification.md) — the contract; §3 above is the as-built version
- [SA-docs/02-component-diagram.md](../SA-docs/02-component-diagram.md) §4 — what each per-resource read grant is _for_
- [SA-docs/04-authentication-authorization.md](../SA-docs/04-authentication-authorization.md) §6.1 — the read matrix §5 above mirrors
- `apps/backend/src/main/java/org/phuchoang/management/shared/security/SecurityConfig.java` — the authoritative RBAC rules
