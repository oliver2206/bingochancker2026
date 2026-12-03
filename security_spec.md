# Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Master Game Anchor (`/games/main`)**: Only verified admins (`oliveriinathanieltolentino@gmail.com` or UIDs registered in `/admins/{uid}`) may create or update `/games/{gameId}`. Game deletion is forbidden.
2. **Card Ownership & Orphan Prevention (`/cards/{cardId}`)**: Every card MUST reference an existing `/games/{gameId}` document (`exists(...)` on create), enforce immutable `gameId` and `createdAt`, and only be created, modified, or deleted by verified admins.
3. **Claim Identity & State Integrity (`/claims/{claimId}`)**:
   - Claims can only be created by signed-in, email-verified users (`request.auth.token.email_verified == true`), with `submittedByUid == request.auth.uid`, referencing an existing `/games/{gameId}`, and forced to `status == 'PENDING'` on creation.
   - Only admins can transition `status` (`PENDING` -> `APPROVED` | `REJECTED`), and all submission fields (`cardId`, `playerName`, `submittedByUid`, `gridFlat`, `isValid`, `matchedPatternNames`, `missingCount`, `submittedAt`) remain immutable.
   - Users may only read their own claims; only admins can read or clear all claims.
4. **Admin Escalation Prevention (`/admins/{adminId}`)**: Only the bootstrapped owner (`oliveriinathanieltolentino@gmail.com` with `email_verified == true`) can create, list, or delete `/admins/{adminId}` documents. No user can self-assign admin privileges.
5. **Temporal & Structural Boundaries**: All `createdAt`, `submittedAt`, and `updatedAt` timestamps MUST equal `request.time`. All string lengths, array sizes, and document IDs (`^[a-zA-Z0-9_\-]+$`, max 128) are strictly bounded.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Game Mutation**: Unauthenticated client attempts `update` on `/games/main` to inject `calledNumbers: [7]`. -> **REJECTED** (`isAdmin()` false).
2. **Self-Admin Escalation**: Verified non-owner user attempts `create` on `/admins/{myUid}` with their own UID. -> **REJECTED** (`isBootstrappedAdmin()` false).
3. **Unverified Email Claim Spoof**: User with `email_verified: false` (even matching admin email) attempts `create` on `/claims/clm_1`. -> **REJECTED** (`isVerifiedUser()` false).
4. **Claim Identity Spoofing**: Authenticated user A attempts `create` on `/claims/clm_2` with `submittedByUid: "userB"`. -> **REJECTED** (`submittedByUid == request.auth.uid` false).
5. **Auto-Approved Claim Bypass**: Authenticated user attempts `create` on `/claims/clm_3` with `status: "APPROVED"`. -> **REJECTED** (`status == 'PENDING'` false).
6. **Shadow Field Injection on Card**: Admin attempts `create` on `/cards/card_99` with an extra field `isWinner: true`. -> **REJECTED** (`hasOnly(...)` false).
7. **Orphaned Card Creation**: Admin attempts `create` on `/cards/card_orphan` with `gameId: "nonexistent_game"`. -> **REJECTED** (`exists(/games/nonexistent_game)` false).
8. **ID Poisoning Attack**: Client attempts `create` on `/claims/../../admins/hack` or 500-char ID. -> **REJECTED** (`isValidId()` regex/length false).
9. **Timestamp Forgery**: Admin attempts `update` on `/games/main` with `updatedAt: "2020-01-01T00:00:00Z"` instead of `request.time`. -> **REJECTED** (`updatedAt == request.time` false).
10. **Array Exhaustion ("Denial of Wallet")**: Admin attempts `update` on `/games/main` with 100 items in `calledNumbers` or 30 items in `customPatternFlat`. -> **REJECTED** (`size() <= 75` / `size() == 25` false).
11. **PII / Claim Scraping Query**: Non-admin user attempts `list` on `/claims` without filtering `where('submittedByUid', '==', auth.uid)`. -> **REJECTED** (`resource.data.submittedByUid == request.auth.uid` false).
12. **Immutable Claim Tampering**: Admin attempts `update` on `/claims/clm_1` changing `playerName` or `submittedByUid` alongside `status`. -> **REJECTED** (`affectedKeys().hasOnly(['status', 'updatedAt'])` and immutability checks fail).
