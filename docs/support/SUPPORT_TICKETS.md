# REM-132 — Support tickets

**Status:** `IN_PROGRESS` — repository implementation and selected backend checks are complete; rules-emulator and Android verification remain outstanding. This document describes the code in this branch. It is not evidence of deployment or production use.

## Scope and separation

An ordinary account question uses a support ticket. It is not a bug report, improvement suggestion, dispute, or safety incident. Those workflows retain their own collections, queues, authorization, and lifecycle. The support flow does not route or mutate records in those systems.

A customer submits a bounded subject and description and receives a `SUP-...` reference. The reference is useful for tracking and dictation; it is not an access token. Customer list, thread, create, and reply calls derive the owner from authenticated context and re-check ownership server-side.

## Status and reply behavior

The ticket statuses are `OPEN`, `IN_PROGRESS`, `WAITING_FOR_USER`, and terminal `CLOSED`.

- A customer reply to an open, in-progress, or waiting ticket moves it to `OPEN` so it returns to the queue.
- A customer reply to a closed or malformed-status ticket is refused. It never silently reopens a closed ticket.
- An operator reply preserves the current status.
- Status changes are explicit operator actions, validated against the transition graph; `CLOSED` has no outgoing transition.
- The operator queue returns `OPEN`, `IN_PROGRESS`, and `WAITING_FOR_USER` tickets, not closed history.

Messages are bounded, cleaned, and redacted server-side. The Android input limits are usability checks; they do not replace server validation.

## Operator access and audit

The operator queue, detail, and update callables each require `support.ticket.manage`; server-side callable authorization is the security boundary. The native Android app no longer exposes operator destinations: customer support submission, list, thread, and reply routes remain, while operator queues were removed from native navigation. The local `admin-dashboard/` engineering prototype reads only a minimized queue through `getOperatorDashboardQueue`; it does not perform ticket updates or establish an approved operational portal. Any future operational web surface must use server callables rather than direct browser reads or client-written claims and must retain audited sensitive reads and actions. The `support_officer` role receives the ticket capability without acquiring payment, KYC-document, or private-message access.

Sensitive operator queue/detail reads are recorded in the sensitive-access ledger. Each operator reply or status change writes its `SUPPORT_TICKET_ACTION` audit row in the same Firestore transaction as the ticket update. Audit metadata identifies the actor, owner, reference, and action; it does not copy the private message text. A failed audit write aborts the mutation.

## Storage boundary and idempotency

Ticket records are in `support_tickets/{reference}` with customer/operator messages below `messages` and operator action markers below `operator_actions`. Create/reply/update idempotency markers live in `support_ticket_requests` or the ticket action subcollection; daily reference sequences live in `support_ticket_sequences`. Firestore rules deny all direct client reads/writes to those records. The callable layer is the only supported access path.

Client request IDs are validated and converted to actor-scoped hashes before storage. The raw idempotency key is not persisted. Create/reply/operator mutations use transactions to avoid duplicate references, messages, or actions on exact retries. The customer list and operator queue composite indexes are declared in `firestore.indexes.json`.

## Implemented entry points

- Backend policy: `functions/src/supportTickets.ts`.
- Callable handlers: `functions/src/index.ts` (`createSupportTicket`, `getMySupportTickets`, `getMySupportTicket`, `replyToSupportTicket`, `getSupportTicketQueue`, `getSupportTicketDetails`, `updateSupportTicket`).
- Android payload model and parser: `app/src/main/java/com/example/data/remote/SupportTicketModels.kt`.
- Android typed callable contracts/wrappers: `CallableContracts.kt` and `FirebaseService.kt`.
- Customer UI: `SupportTicketCenterSheet.kt`, `NavigationDrawer.kt`, and `MainScreen.kt`. The former native operator queue route is decommissioned. The separate local `admin-dashboard/` prototype consumes only the read-only queue callable; no operational web deployment or provisioning is established.
- Rules and indexes: `firestore.rules` and `firestore.indexes.json`.

## Verification state

Executed locally:

- Functions TypeScript build and lint.
- Full Functions suite: 2,983/2,983 passed; the focused seven-file related run passed 105/105.
- Capability parity and enforcement guards; admin audit classification; callable handler registration; contract and ViewModel reachability; Firestore index coverage (26/26); string resource/localization checks; and operator-sheet capability-gating checks.

Not executed here:

- `rules-test/firestore.rules.test.mjs` against the Firestore emulator.
- Android compile, parser/JVM tests, Compose/UI tests, or device verification.

The sandbox has no Java/JDK or Android SDK, so the Android and emulator checks remain pending. No deployment or production action occurred. Ticket retention duration and any operational service-level target are not set by this implementation; determine them before production use.
