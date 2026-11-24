# MIG16 remaining proof package — PREPARED, NOT EXECUTED

The corrected scenarios are INTEGRATED into `../w01_mig16_assertions.sql`, which the owned runner
uploads and executes before cleanup; the runner invocation count is unchanged. This consolidated
file is **prepared only** — no PostgreSQL execution has occurred and no pass/fail is claimed.
CANONICAL EXECUTABLE: `../w01_mig16_assertions.sql` ONLY. All files in this directory are
ARCHIVED / SUPERSEDED history and must NOT be executed. In particular `mig16_remaining_assertions.sql`
contains an obsolete invalid nested ROLLBACK, and `two_connection_race.sh` exits 2 immediately
(true two-session race is unimplemented). The corrected scenarios live exclusively in the canonical file.

- `setrole_assertions.sql` — exact-overload ACL via `to_regprocedure`, `aclexplode(coalesce(proacl, acldefault(...)))` for PUBLIC, real `SET LOCAL ROLE service_role` positive control and real `SET ROLE anon/authenticated` denials.
- `rollback_assertions.sql` — claim/complete transition inside a transaction followed by `ROLLBACK`, asserting intent state restored and no leaked `payment_url`.
- `two_connection_race.sh` — two independent psql sessions with an advisory barrier and short lease: A holds, B reacquires after expiry and completes, A's late completion must be fenced. Intended only for a disposable rehearsal DB.

Dependency order when connectivity returns: the owned runner creates the disposable DB, applies
migrations and executes the integrated assertions (including SET ROLE, serial takeover and
rollback) before its cleanup. The old `two_connection_race.sh` is DISABLED and archived: its A transaction rolled back and its
variable names were wrong, so it never proved a takeover. A true two-session race remains a
separate, unimplemented gate. Do not execute the archived script. Two-connection concurrency, SET ROLE and rollback are explicitly NOT proven by the existing
serial fixture. No production DB, role, config or provider is touched by these files.
