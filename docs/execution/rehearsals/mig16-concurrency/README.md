# MIG16 remaining proof package — PREPARED, NOT EXECUTED

These files extend the accepted serial state fixture with the still-open proof items. They are
**not run** and produce no pass/fail claim:

- `setrole_assertions.sql` — exact-overload ACL via `to_regprocedure`, `aclexplode(coalesce(proacl, acldefault(...)))` for PUBLIC, real `SET LOCAL ROLE service_role` positive control and real `SET ROLE anon/authenticated` denials.
- `rollback_assertions.sql` — claim/complete transition inside a transaction followed by `ROLLBACK`, asserting intent state restored and no leaked `payment_url`.
- `two_connection_race.sh` — two independent psql sessions with an advisory barrier and short lease: A holds, B reacquires after expiry and completes, A's late completion must be fenced. Intended only for a disposable rehearsal DB.

Dependency order when connectivity returns: safe runner (owned by the other work stream) creates
the disposable DB and applies migrations; then run setrole/rollback on that DB, then the race
script. Two-connection concurrency, SET ROLE and rollback are explicitly NOT proven by the existing
serial fixture. No production DB, role, config or provider is touched by these files.
