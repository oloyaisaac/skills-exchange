# Agent 3 Dependency Map — FULL-006–FULL-061

Directed `depends_on` edges read from current `prd.json`. `FULL-001`–`FULL-005` are **outside this assignment**
(owned by other agents) and were not edited. `FULL-025`, `FULL-029`, `FULL-030`, `FULL-036`, `FULL-041`,
`FULL-046` have no `depends_on` edges.

## Edges

| Story | depends_on | Note |
|---|---|---|
| FULL-006 | FULL-003, FULL-005 | cross-agent dependency (not mine) |
| FULL-007 | FULL-002, FULL-004, FULL-005, FULL-006 | cross-agent dependency (not mine) |
| FULL-008 | FULL-001, FULL-006 | cross-agent dependency (not mine) |
| FULL-009 | FULL-008 |  |
| FULL-010 | FULL-001, FULL-005 | cross-agent dependency (not mine) |
| FULL-011 | FULL-010 |  |
| FULL-012 | FULL-011 |  |
| FULL-013 | FULL-012 |  |
| FULL-014 | FULL-013 |  |
| FULL-015 | FULL-014 |  |
| FULL-016 | FULL-001, FULL-020 | cross-agent dependency (not mine) |
| FULL-017 | FULL-016 |  |
| FULL-018 | FULL-016, FULL-017 |  |
| FULL-019 | FULL-010, FULL-016 |  |
| FULL-020 | FULL-001, FULL-005, FULL-015 | cross-agent dependency (not mine) |
| FULL-021 | FULL-001 | cross-agent dependency (not mine) |
| FULL-022 | FULL-021 |  |
| FULL-023 | FULL-022 |  |
| FULL-024 | FULL-023 |  |
| FULL-025 | — |  |
| FULL-026 | FULL-025 |  |
| FULL-027 | FULL-026 |  |
| FULL-028 | FULL-024 | implemented (outbox+sweep+retention); FCM/deployment evidence pending |
| FULL-029 | — |  |
| FULL-030 | — |  |
| FULL-031 | FULL-019 |  |
| FULL-032 | FULL-031 |  |
| FULL-033 | FULL-031 |  |
| FULL-034 | FULL-009, FULL-031 |  |
| FULL-035 | FULL-034 |  |
| FULL-036 | — |  |
| FULL-037 | FULL-036 |  |
| FULL-038 | FULL-037 |  |
| FULL-039 | FULL-036 |  |
| FULL-040 | FULL-019, FULL-039 |  |
| FULL-041 | FULL-030, FULL-039 |  |
| FULL-042 | FULL-029 |  |
| FULL-043 | FULL-042 |  |
| FULL-044 | FULL-019, FULL-039 |  |
| FULL-045 | FULL-044 |  |
| FULL-046 | — |  |
| FULL-047 | FULL-045, FULL-046 |  |
| FULL-048 | FULL-024, FULL-029, FULL-035, FULL-038 |  |
| FULL-049 | FULL-007, FULL-018, FULL-028, FULL-040, FULL-043, FULL-045, FULL-048 |  |
| FULL-050 | FULL-049, FULL-047, FULL-041 |  |
| FULL-051 | FULL-001 | cross-agent dependency (not mine) |
| FULL-052 | FULL-025 |  |
| FULL-053 | FULL-025, FULL-028 |  |
| FULL-054 | FULL-036 |  |
| FULL-055 | FULL-037, FULL-038 |  |
| FULL-056 | FULL-001 | cross-agent dependency (not mine) |
| FULL-057 | FULL-001 | cross-agent dependency (not mine) |
| FULL-058 | FULL-001 | cross-agent dependency (not mine) |
| FULL-059 | FULL-001 | cross-agent dependency (not mine) |
| FULL-060 | FULL-001 | cross-agent dependency (not mine) |
| FULL-061 | FULL-001 | cross-agent dependency (not mine) |

## Dependency-aware subqueues used

- **Q1 (D-86 stop):** FULL-006…020 — provider/collection/money scope; not advanced.
- **Q2 (marketplace, pre-existing):** FULL-021→022→023→024; FULL-025 standalone.
- **Q3 (external/device):** FULL-025→FULL-026→FULL-027; FULL-024→FULL-028; FULL-029 standalone.
- **Q4 (operator decision):** FULL-019→FULL-031→FULL-032/033; FULL-009+FULL-031→FULL-034→FULL-035; FULL-030→FULL-041.
- **Q5 (identity/security):** FULL-036→FULL-037→FULL-038; FULL-036→FULL-039→FULL-040; FULL-019→FULL-039.
- **Q6 (privacy/export/retention):** FULL-029→FULL-042→FULL-043; FULL-019+FULL-039→FULL-044→FULL-045; FULL-046→FULL-047.
- **Q7 (integration/readiness):** FULL-007/018/028/040/043/045/048→FULL-049→FULL-050; FULL-047/FULL-041→FULL-050.
- **Q8 (collection evidence):** FULL-051…061 each depend on FULL-001 (cross-agent).
