# Security Specification & Payload-First Verification

## 1. Data Invariants
1. **Strict Ownership**: Every `UserProfile`, `AnalysisRecord`, and `AnalysisFeedback` document belongs strictly to `request.auth.uid` under `/users/{userId}`. No user may read, list, create, update, or delete another user's records.
2. **Verified Email Requirement**: All database writes require `request.auth.token.email_verified == true`.
3. **Referential Integrity (Master Gate)**:
   - An `AnalysisRecord` cannot be created unless the parent `/users/{userId}` document exists.
   - An `AnalysisFeedback` document cannot be created unless the referenced `/users/{userId}/analyses/{analysisId}` document exists.
4. **Temporal & Identity Immutability**: `createdAt` must equal `request.time` on creation and cannot be altered. `uid` must equal `request.auth.uid` and cannot be altered on updates.
5. **Bounded Payloads**: Every string, array, and ID has strict `.size()` and regex bounds (`^[a-zA-Z0-9_\-]+$`) to prevent resource exhaustion and shadow-field injection (`keys().hasOnly(...)`).

## 2. Adversarial "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. **Cross-User Read**: Authenticated user A reads `/users/userB/analyses/rec1`.
2. **Cross-User List**: Authenticated user A lists `/users/userB/analyses`.
3. **User Enumeration**: Authenticated user A lists `/users`.
4. **Identity Spoofing on Create**: User A writes `/users/userA/analyses/rec1` with `uid: "userB"`.
5. **Shadow Field Injection**: User A creates `AnalysisRecord` with an extra field `isAdmin: true`.
6. **Unverified Email Write**: User with `email_verified: false` attempts to create a `UserProfile`.
7. **Orphaned Analysis**: User A creates `/users/userA/analyses/rec1` before `/users/userA` exists.
8. **Orphaned Feedback**: User A creates `/users/userA/feedback/fb1` referencing a non-existent `analysisId`.
9. **Client Timestamp Forgery**: User A creates `AnalysisRecord` with a backdated `createdAt` instead of `request.time`.
10. **ID Poisoning**: User A writes `/users/userA/analyses/../../etc/passwd` or a 200-char ID.
11. **Oversized Array / String Poisoning**: User A creates `AnalysisRecord` with `redFlags` of 25 items or `title` > 180 chars.
12. **Immutable Field Mutation**: User A updates `/users/userA` attempting to change `uid` or `createdAt` or `email`.
