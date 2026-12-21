# SJ Call AI Assistant — Security Specification

## 1. Data Invariants
1. Every tenant resource (`agents`, `phoneNumbers`, `knowledgeBases`, `calls`, `notifications`, `appointments`, `supportTickets`) lives strictly inside `/organizations/{orgId}/...` and cannot be read or modified by non-members.
2. User profile documents (`/users/{userId}`) contain PII (`email`) and are readable/writable only by the owning UID or a verified platform admin.
3. Membership records (`/organizations/{orgId}/members/{memberId}`) are the Master Gate for tenant access. Only an `owner` or `admin` can invite/update/remove members; users cannot self-promote to `owner` or `admin`.
4. All document IDs match `^[a-zA-Z0-9_\-]+$` and are bounded to 128 characters.
5. All string fields enforce explicit `.size()` bounds; arrays enforce `.size() <= MAX`.
6. Creation timestamps (`createdAt`) and update timestamps (`updatedAt`) strictly match `request.time`.
7. Call recording is disabled by default unless explicit consent (`consentGranted`) is captured.
8. Ownership fields (`ownerId`, `uid`, `id`) are immutable after creation.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. Cross-tenant agent read: User B requests `GET /organizations/{orgA}/agents/{agentId}`.
2. Self-role escalation: Member sends `UPDATE /organizations/{orgA}/members/{uidB}` with `{ role: "owner" }`.
3. Ghost/shadow field injection: User creates agent with extra field `{ isAdmin: true }`.
4. PII scraping: User B calls `GET /users/{uidA}`.
5. Spoofed ownerId: User A creates agent with `{ ownerId: "uidB" }`.
6. Unverified email spoof: Token with `email: "sjtutorai@gmail.com"` and `email_verified: false`.
7. ID poisoning: Creating document with 1500-char ID or slashes/dots.
8. Timestamp forgery: Creating call record with `createdAt` in the past.
9. Immutable field mutation: Updating `agent.ownerId` or `org.ownerId`.
10. Unbounded array injection: Sending 100 entries in `supportedLanguages`.
11. Unscoped list query: Attempting to `list /users`.
12. Terminal call tampering: Updating a `Completed` call's `status` back to `Active`.
