# Security Specification & Payload-First TDD

## Data Invariants
1. Every document in `users`, `timetableSlots`, `curriculumOutcomes`, `lessonPlans`, `lessonEvaluations`, `workplaceScenarios`, `questionBanks`, `examAnalyses`, and `uploadedDocuments` belongs strictly to a single verified teacher (`ownerId == request.auth.uid && request.auth.token.email_verified == true`).
2. `ownerId` and `createdAt` are immutable on updates; `createdAt` and `updatedAt` must equal `request.time`.
3. Document IDs must satisfy `^[a-zA-Z0-9_\-]+$` with max length 128.
4. All strings and arrays are strictly bounded by size limits to prevent payload exhaustion.
5. `list` queries are enforced by `resource.data.ownerId == request.auth.uid` in rules—never delegated solely to client filters.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated read on `/timetableSlots/slot_1` -> `PERMISSION_DENIED`
2. Unverified email user writing `/users/uid_1` -> `PERMISSION_DENIED`
3. Spoofed `ownerId` (writing `ownerId: "other_uid"`) on `/curriculumOutcomes/out_1` -> `PERMISSION_DENIED`
4. Cross-user `list` query on `/lessonPlans` without owner filter -> `PERMISSION_DENIED`
5. Shadow field injection (`{ isAdmin: true }`) on `/users/uid_1` -> `PERMISSION_DENIED`
6. Forged client timestamp (`createdAt: "2020-01-01"`) on `/lessonPlans/plan_1` -> `PERMISSION_DENIED`
7. Mutating `ownerId` during `update` on `/curriculumOutcomes/out_1` -> `PERMISSION_DENIED`
8. Mutating `createdAt` during `update` on `/lessonPlans/plan_1` -> `PERMISSION_DENIED`
9. Invalid document ID (`slot/../evil`) on `/timetableSlots/slot..evil` -> `PERMISSION_DENIED`
10. Oversized string (> 1200 chars) in `outcomeText` -> `PERMISSION_DENIED`
11. Unbounded array (> 30 items) in `questions` on `/questionBanks/bank_1` -> `PERMISSION_DENIED`
12. Invalid status enum (`status: "hacked"`) on `/curriculumOutcomes/out_1` -> `PERMISSION_DENIED`
