# Benchmark Remediation — Architecture Impact

Software Architecture — v0.1 addendum. One section per `SA-docs/` document that `Benchmark/07-improvement-roadmap.md` and `08-hazard-fix-specs.md`'s `IP-01`…`IP-11` fixes touch, change, or contradict. Nothing here is a code change or a redrawn diagram — every item below is either a documented fact about the system as it exists today, a forward note about an edit due once a fix lands, or an open decision presented for someone to make. **Written before any fix but `IP-09` had landed** — Sprints 9 and 10 (`PM-docs/epic-k-sprint-plan.md`) have since shipped `IP-01`–`IP-08`/`IP-11` (only `IP-10` remains unscheduled), so several sections below now describe a "not yet landed"/"still open" state that no longer holds. §2 and §7.2 have been updated in place to reflect what shipped (the `IP-05` pagination decision); §1, §4, §5, and §6 have not been re-verified against the post-Sprint-9/10 codebase and should be read as-written, not as current status — cross-check `epic-k-sprint-plan.md` before relying on any "once `IP-*` lands" phrasing below.

---

## 1. `01-system-overview.md` §5 — deployment characteristics

Two things this section is currently silent on, one of which is already true regardless of whether this document says so:

- **Connection pooling has no documented size.** §5 says "one schema, one connection pool, shared by all modules" but states no number. Today that number is HikariCP's framework default of 10 — the confound `06-conclusions-and-recommendations.md` §2 identifies as the single largest lever in the whole benchmark set. Once `IP-01` lands, §5 should state the chosen size explicitly, the same way it already states other deployment facts as numbers rather than leaving them implicit.
- **Observability is real, permanent, and undocumented.** §5 says nothing about actuator, Micrometer, or metrics anywhere. As of this document, that's inaccurate by omission: `apps/backend/pom.xml` carries `spring-boot-starter-actuator` and `micrometer-registry-prometheus` as permanent dependencies (not benchmark-session scaffolding); `application-benchmark.properties` exposes `/actuator/health`, `/actuator/metrics`, and `/actuator/prometheus` only under the `benchmark` Spring profile, on a dedicated `:8081` management port; `SecurityConfig.java:161-170` gates `/actuator/**` on the main port behind `SYSTEM_ADMINISTRATOR` and permits only `/actuator/health` unauthenticated. On top of that, `Benchmark/benchmark-strategy/06-dashboard-building.md` specifies a full six-dashboard Grafana/Prometheus stack (Benchmark Overview, HTTP & Load Testing, JVM Runtime, Spring Boot Runtime, MySQL Performance, Performance Correlation) built against exactly this metrics surface. **This is `06-conclusions-and-recommendations.md` §6 recommendation #9 (`IP-09`) already done, and exceeded** — `08-hazard-fix-specs.md`'s `IP-09` entry is being corrected to reflect this (see that document). §5 should gain an observability row describing this capability; it currently reads as if the system has none.

  Worth flagging alongside this: `06-dashboard-building.md` is a sixth document in a folder (`benchmark-strategy/`) that its own `README.md`, `01-benchmark-strategy.md` §11's out-of-scope list, and the top-level `Benchmark/README.md` all used to describe as a "five-part design" — leaving the observability design out of every route a reader would take to find it. **That gap is now closed**: all three were corrected when the v0.0 and v0.1 document sets were merged into `docs/`, and `06-dashboard-building.md` now appears in the folder's own reading order. It was a Benchmark cross-reference gap rather than an SA-docs one, and is recorded here because it is what surfaced this section's own gap — which remains open: §5 still has no observability row.

## 2. `api-specification.md`

Two open decisions this document doesn't make, both already load-bearing on the API contract:

- **Decision #8 (pagination defaults/cap) is superseded by `IP-05`, for most but not all of §3's endpoints.** §3 documents the current envelope verbatim: `{content: [...], page, size, totalElements, totalPages}`, and decision #8 fixes the default/cap/invalid-page behavior around it. `IP-05`'s page-number-vs-cursor decision has been made: Prev/Next-only, keyset (cursor) pagination, shipped for `GET /students`, `/books`, `/courses`, `/enrollments`, `/me/books`, `/me/courses` (`shared/paging/CursorPage.java`, returning `{content: [...], nextCursor}` — no `totalElements`/`totalPages`, since no use case ever promised a page count, `BA-docs/non-functional-requirements.md` §3.1). Staff-account listing (`GET /staff-accounts`) was **not** converted and still returns the original `PageResponse` envelope decision #8 describes. The contract is now a documented split, not one decision superseded cleanly by another — `api-specification.md` §3 needs a successor decision recorded here: decision #8 stays as-is for staff accounts, and a new decision documents the cursor envelope for the six converted endpoints.
- **§6's "no rate limiting" is an explicit, named decision — and `IP-08` has one option that reverses it and one that doesn't.** `IP-08` proposes either a bulkhead (a dedicated, bounded thread pool for the auth endpoint) or rate-limiting/`429` once a login queue passes a threshold. A bulkhead is invisible at the API layer — no client-observable change, no contract edit, §6 stays correct as written. Rate-limiting is not: it introduces a new response the API can return that §6 currently rules out by name. If that path is chosen, it is the same shape of move `01-benchmark-strategy.md` §2.1 already made once, reversing `Testing/01-test-strategy.md`'s load-testing exclusion "deliberately, and with a reason" — §6 would need the same treatment: the decision restated with the reason for reversing it, not silently dropped. This document does not choose between the two options; see `BA-docs/non-functional-requirements.md` §3.2 for the same open choice at the business-requirements layer.

## 3. `05-database-schema.md`

**Line 189 already names the exact condition `IP-02` now satisfies.** The document rules out additional indexes "without a known query pattern to justify them" — a deliberate, stated bar, not an oversight. `IP-02`'s `FULLTEXT` (or equivalent) index on the student/book/course search columns is the first index addition in this system made *because* that bar is met: the leading-wildcard `LIKE` scan is not a hypothetical query pattern, it is the single worst measured latency in the entire benchmark set (`BM-BK-001`, p95 up to 8.57 s at S3). Once `IP-02` lands, this section gains its first indexing entry — framed as the bar being met, not as an exception carved into it.

## 4. `tactical-ddd-design.md` §9 — a guarantee the system does not currently keep

This is the sharpest finding in this document. §9 (lines 120-131) states the `StudentDeleted`/`CourseDeleted` cascade has "an at-least-once delivery guarantee even across a process restart," attributing it to Spring Modulith's Event Publication Registry. **That claim is not true today.** `06-conclusions-and-recommendations.md` §3.5 measured 568 of 801 `EVENT_PUBLICATION` rows still incomplete more than 30 minutes after a 200-student burst delete — not delayed, permanently dropped, because `AsyncConfig`'s executor (core=2, max=4, queue=50, unchanged as of this document) rejects tasks under that load and `ThreadPoolTaskExecutor` does not retry a rejection.

This is not a case of the architecture document being silent on something (like §5's pool size) or ruling something out deliberately (like `api-specification.md` §6). It's a stated guarantee that the current configuration does not honor under a realistic burst. `IP-06` is what restores the claim — whichever of its three approaches is chosen (wider pool/queue, retry/backoff, or a bounded input size), the fix's job is specifically to make §9's sentence true again, not to add a new capability. Until `IP-06` lands, a reader relying on §9's guarantee for anything — a future listener, an audit report — would be relying on something currently false under load. Worth stating plainly rather than leaving implicit.

## 5. `06-low-level-design.md` — `EnrollmentService.search`, due for a follow-up edit

Line 557 accurately describes what `EnrollmentService.search` does today: "the **constant** side of a page is resolved once, outside the per-row mapping, so a page of 20 costs one lookup for that side rather than 20 identical ones." That's correct and complete for the constant side — but it says nothing about the *varying* side, which is exactly where `06-conclusions-and-recommendations.md` §3.2 found the N+1 (`courseLookup.summaryOf(...)` called once per row). `IP-04` fixes the varying side by porting `BookService`'s per-page memo pattern to it. Once that lands, line 557's description will be accurate-but-incomplete in the other direction — it will describe a bottleneck that no longer exists without describing the fix that removed it. Flagged here as a known follow-up edit; not made now, since `IP-04` hasn't landed and there's no new behavior yet to describe accurately.

## 6. `02-component-diagram.md` — no component for what doesn't exist yet

§2.1's diagram shows one Spring Security box in front of every controller and one MySQL box underneath — no session-store component, and no bulkhead/rate-limiter component, because neither exists in the running system. Two of the still-open `IP-*` items would each add one:

- **If `IP-08` chooses a bulkhead**, the diagram needs a new box between Spring Security and the controllers (or a sub-box inside the existing Tomcat boundary) representing the dedicated auth thread pool.
- **If `IP-10` is ever promoted out of "tracked, not scheduled"** (`07-improvement-roadmap.md` Phase 5), the MySQL box gains a sibling — a Redis (or equivalent) session store — replacing the implicit in-process session state the diagram currently doesn't draw at all.

Neither is drawn now. Both are deferred until the corresponding fix actually lands, consistent with this whole document's rule: describe what's true today and what a fix would change, not what a fix might eventually look like.

## 7. `03-sequence-diagrams.md` — one diagram draws the hazard being fixed

Unlike every section above, this one diagram doesn't just relate to the improvement plan abstractly — it draws H2's N+1 as the current, correct-as-documented design. The rest of this section's findings are text flags, matching the rest of this document; this one gets an actual redrawn diagram, because its fix has no open decision left to presuppose.

### 7.1 §5.4 (`UC-11`/`UC-20` list view) — drawn now, not deferred

Lines 779-852 show the constant side of a page resolved once (`Svc->>SLookup: summaryOf(studentId)`, noted "resolved once — the student is constant across the page," line 817) immediately followed by `loop per row: Svc->>CLookup: summaryOf(courseCode)` for the varying side (lines 823-826) — and the mirrored course-filtered branch loops per-row on `SLookup.summaryOf(studentId)` (lines 844-847). This is exactly what `06-conclusions-and-recommendations.md` §3.2 measured and `IP-04` fixes by porting `BookService`'s per-page memo pattern. Every other item in this document was left as a flag because some part of its "after" state is still undecided (a UX choice, a pool-sizing choice); `IP-04`'s is not — the memo pattern already exists and works in this same codebase, so drawing the target shape doesn't presuppose anything:

```mermaid
sequenceDiagram
    actor Caller as Registrar / Course Administrator
    participant Sec as Spring Security
    participant Ctrl as EnrollmentController
    participant Svc as EnrollmentService
    participant SLookup as StudentLookup
    participant CLookup as CourseLookup
    participant Repo as JdbcEnrollmentRepository
    participant DB as MySQL

    Caller->>Sec: GET /api/v1/enrollments?studentCode=… | courseCode=…
    Sec->>Ctrl: forward request (auth gate as in 03-sequence-diagrams.md §2.1)
    Ctrl->>Svc: search(studentCode, courseCode, pageable)
    alt filtered by studentCode
        Svc->>SLookup: summaryOf(studentId)
        Note over Svc,SLookup: resolved once — the student is constant across the page (unchanged from today)
        Svc->>Repo: findByStudentId(studentId, pageable)
        Repo->>DB: SELECT ... LIMIT/OFFSET + COUNT
        DB-->>Repo: rows
        Repo-->>Svc: Page[Enrollment]
        Svc->>CLookup: summaryOfAll(distinctCourseCodesInPage)
        Note over Svc,CLookup: IP-04 — one bulk IN-clause lookup for the page's distinct courses, replacing the per-row loop, mirroring BookService's owner-code memo
        CLookup-->>Svc: Map[CourseCode, CourseSummary]
        Svc-->>Ctrl: Page[EnrollmentDetail] (mapped from the page-scoped map, not per-row calls)
        Ctrl-->>Caller: 200 OK
    else filtered by courseCode
        Note over Svc,SLookup: mirror of the branch above — one bulk StudentLookup call, not a per-row loop
    end
```

The only change from today's diagram is the `loop per row` block replaced by one `summaryOfAll` call and a map-based mapping step — everything else (the constant-side resolution, the `alt`/validation structure, the response shape) is unchanged, because `IP-04` doesn't touch any of that.

### 7.2 Four search/list diagrams — flagged, not drawn

`UC-13` (§2.4), `UC-14` (§3.5), `UC-15` (§4.4), and `UC-16`'s `/me/courses`/`/me/books` (§7.1) each show `Repo->>DB: SELECT ... WHERE ... LIMIT/OFFSET (+ COUNT for totalElements)` and a response carrying `page, size, totalElements, totalPages`. That one line encodes three separate things, and the three `IP-*` items affect it differently:

- **`IP-02`** (the `FULLTEXT`/index-friendly search) changes nothing about these diagrams — it's an internal query-plan change behind the same `WHERE` clause, not a call-sequence change.
- **`IP-03`** (drop the double `COUNT(*)`) changes the "(+ COUNT for totalElements)" annotation — once landed, the count is computed once per query and reused, not issued as a second scan every page.
- **`IP-05`** (keyset pagination) changes `LIMIT/OFFSET` to a cursor predicate, and would change the response shape shown at every `200 OK` in these four diagrams.

**Still not drawn here as an "after" diagram, but no longer because the decision is open — it's been made and shipped.** `IP-05`'s page-number-vs-cursor decision resolved to Prev/Next-only, cursor-based pagination (`BA-docs/non-functional-requirements.md` §3.1; `Benchmark/10-customer-performance-summary.md` §4), landed for the student/book/course search endpoints and `/me/books`/`/me/courses` behind `shared/paging/CursorPage.java`. `UC-13`/`UC-14`/`UC-15`/`UC-16`'s four diagrams should now be redrawn — `Repo->>DB: SELECT ... LIMIT/OFFSET (+ COUNT for totalElements)` becomes `WHERE <key> > :cursor ORDER BY <key> LIMIT :limit` (no count query at all, per `IP-03`'s coupling note resolving the same way `IP-05` did), and the `200 OK` response shape becomes `{content, nextCursor}`. Not redrawn in this pass — this document's own scope is impact-flagging, not redrawing v0.0 diagrams — but the open condition that justified deferring it no longer holds, so this is now a ready-to-do edit rather than a blocked one.

### 7.3 Confirmed non-findings

`IP-01`/`IP-07` (pool/buffer-pool sizing) touch nothing in this document's notation — no lifeline or call represents a connection pool or a buffer pool at this level of abstraction. `IP-06` (async retry/pool sizing) was already out of scope before this task existed: §8's own closing note excludes "transaction isolation levels, retry policy, and timing/performance characteristics of the async event listeners in §6" as "an implementation concern, not an architectural one at this level" (line 1028) — the cascade diagrams in §6.1/§6.2 stay exactly as they are. `IP-08` (login) isn't diagrammed here at all; §8 points to `04-authentication-authorization.md` instead, which this document does not open — whether that file needs a similar note is unresolved, not ruled out.
