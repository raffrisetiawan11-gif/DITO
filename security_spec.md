# DITO Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Admin Gate**: Only verified Google account `raffri.setiawan11@guru.smp.belajar.id` (`email_verified == true`) or UIDs present in `/admins/{uid}` may manage `/admins`, `/settings/adminAuth`, and `/teachers`.
2. **No Public Reads**: Every single read/write requires `request.auth != null && request.auth.token.email_verified == true`.
3. **PII & Credential Isolation**: `/settings/adminAuth` is readable/writable strictly by Admin. `/teachers/{teacherId}` is readable only by Admin or the specific teacher whose `ownerUid == request.auth.uid` or verified `googleEmail == request.auth.token.email`. Plaintext passwords are never stored in Firestore.
4. **Workspace Isolation (Master Gate)**: A teacher may access `/workspaces/{workspaceId}` and its `/documents/{docId}` subcollection only when the parent workspace `ownerUid == request.auth.uid` (or Admin).
5. **Schema & Timestamp Integrity**: All writes validate exact allowed keys (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update), bounded string/list sizes, valid ID regex (`^[a-zA-Z0-9_\-]+$`), immutable `createdAt`/`ownerId`/`ownerUid`, and server timestamps (`request.time`).

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read on `/settings/adminAuth`.
2. Unverified-email user spoofing `raffri.setiawan11@guru.smp.belajar.id` with `email_verified: false` reading `/teachers`.
3. Teacher reading `/settings/adminAuth`.
4. Teacher listing all `/teachers` without matching `ownerUid` or `googleEmail`.
5. Teacher injecting shadow field `isAdmin: true` into `/teachers/{id}` or `/workspaces/{id}`.
6. Teacher modifying `isActive`, `passwordHash`, or `googleEmail` on their own `/teachers/{id}` record.
7. Teacher creating `/workspaces/other_teacher` with someone else's `ownerUid`.
8. Teacher reading or writing `/workspaces/admin_workspace/documents/doc1`.
9. Oversized document ID (`> 128` chars) or invalid characters (`../evil`) on any collection.
10. Oversized `title` (`> 300` chars) or invalid `category` (`"hacked"`) on `/workspaces/{id}/documents/{docId}`.
11. Client spoofing `createdAt` or `updatedAt` with a non-`request.time` timestamp on create/update.
12. Deleting `/settings/adminAuth` (even by non-admin or admin).
