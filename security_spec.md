# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Bootstrapped Founder Authority**: Only verified `rahmathalisyed41@gmail.com` (`request.auth.token.email_verified == true`) or a document in `/admins/$(request.auth.uid)` has Founder Admin privileges.
2. **PII Isolation**: User email addresses are stored exclusively in `/users/{userId}/private/info` and readable only by the owner (`request.auth.uid == userId`) or the Founder.
3. **No Self-Assigned Roles**: Standard users creating `/users/{userId}` MUST set `role == 'member'` and `status == 'active'`; only the Founder can set `role == 'founder'` or change `status`.
4. **Master Gate on Subcollections**: `/users/{userId}/workspaces/{workspaceId}` checks parent `/users/{userId}` existence and `status == 'active'` (unless Founder), enforcing `ownerUid == userId`.
5. **Terminal State Locking**: Once a `supportMessages` ticket reaches `status == 'resolved'`, non-Founder users cannot reopen or modify it.
6. **Strict Timestamps & Keys**: All `createdAt` / `updatedAt` timestamps must equal `request.time`, and every collection enforces `keys().hasAll(...)` + `keys().hasOnly(...)` + `affectedKeys().hasOnly(...)`.

## 2. "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unverified Email Spoofing**: Token has `email: "rahmathalisyed41@gmail.com"` and `email_verified: false` attempting to write `/appConfig/global` -> DENIED.
2. **Self-Assigned Role Escalation**: Non-founder user creates `/users/user123` with `role: "founder"` -> DENIED.
3. **Shadow Field Injection on User Profile**: Non-founder updates `/users/user123` with `displayName` + ghost key `isAdmin: true` -> DENIED.
4. **PII Blanket Read / Scraping**: Authenticated `userA` attempts `get` on `/users/userB/private/info` or `list` on `/users` -> DENIED.
5. **Cross-Owner Workspace Write**: `userA` attempts to create `/users/userB/workspaces/ws1` -> DENIED.
6. **Suspended User Workspace Write**: User with `/users/userA.data.status == 'suspended'` attempts to create `/users/userA/workspaces/ws1` -> DENIED.
7. **ID Poisoning**: Authenticated user attempts write to `/users/userA/workspaces/${'x'.repeat(200)}` or invalid chars `bad/id$1` -> DENIED.
8. **Value Poisoning on Curated Stream**: Non-founder attempts to create `/curatedStreams/s1`, or Founder payload has `videoId: "bad"` (not 11 chars) -> DENIED.
9. **Client Timestamp Tampering**: User creates `/supportMessages/m1` with `createdAt` set to a past date instead of `request.time` -> DENIED.
10. **Support Ticket Terminal State Bypass**: User attempts to update `/supportMessages/m1` after `status == 'resolved'` or attempts to inject `adminNotes` -> DENIED.
11. **Insecure Query Scraping**: `userA` runs unbounded `list` on `/supportMessages` without `where('senderUid', '==', userA)` -> DENIED.
12. **Audit Log Tampering**: Non-founder attempts to read or write `/auditLogs/log1`, or Founder attempts to mutate an existing immutable audit log -> DENIED.
