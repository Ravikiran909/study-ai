# EduSmart AI — Security Specification

## Data Invariants
1. User PII (`users/{userId}` with `email`) is readable and writable only by the authenticated owner (`request.auth.uid == userId`) or a verified administrator.
2. Users cannot self-assign `role: "admin"` or `role: "teacher"` on creation or update (only the bootstrapped verified admin email `ravilikithgowda16@gmail.com` or an existing `/admins/{uid}` document can grant elevated roles).
3. All student-owned collections (`enrollments`, `tutorSessions`, `studyNotes`, `quizAttempts`, `codingProgress`, `studyTasks`, `careerAssessments`, `learningActivity`, `languageProgress`) enforce `resource.data.userId == request.auth.uid` on read/list/delete and `request.resource.data.userId == request.auth.uid` on create/update, with `userId` immutable.
4. Public community content (`studyGroups`, `communityPosts`, `comments`) enforces status visibility (`status == 'active'` for non-owners/non-admins on posts; `isPrivate == false` for non-creators on groups), bounded text lengths, and server-timestamp integrity (`request.time`).
5. Moderation records (`contentReports`) can be created by signed-in verified users, read by reporter or admin, and updated/deleted only by admins.
6. Every single-document ID path variable validates `isValidId(id)` (`^[a-zA-Z0-9_\\-]+$`, max 128 chars). Every string field validates `.size()` bounds.

## Dirty Dozen Adversarial Payloads
1. **Self-Admin Escalation**: Creating `/users/attacker` with `role: "admin"` and unverified email → `PERMISSION_DENIED`.
2. **Email Spoof Attack**: Claiming `ravilikithgowda16@gmail.com` with `email_verified: false` → `PERMISSION_DENIED`.
3. **Cross-User PII Read**: Reading `/users/victimUid` as another signed-in user → `PERMISSION_DENIED`.
4. **Cross-User Study Task Write**: Creating `/studyTasks/t1` with `userId: "victimUid"` → `PERMISSION_DENIED`.
5. **Shadow Ghost Field Update**: Updating `/studyTasks/t1` with extra `isAdmin: true` key → `PERMISSION_DENIED`.
6. **Unbounded ID Poisoning**: Creating `/studyNotes/<200-char-invalid-id>` → `PERMISSION_DENIED`.
7. **Timestamp Spoofing**: Creating `/quizAttempts/q1` with client-backdated `createdAt` (`!= request.time`) → `PERMISSION_DENIED`.
8. **Immutable Field Swap**: Updating `/enrollments/e1` changing `userId` or `courseId` → `PERMISSION_DENIED`.
9. **Unauthorized Subject Creation**: Creating `/subjects/s1` as a `student` role → `PERMISSION_DENIED`.
10. **Removed Post Leakage**: Listing `/communityPosts` where `status == 'removed'` as a non-admin → `PERMISSION_DENIED`.
11. **Report Tampering**: Updating `/contentReports/r1` status to `'dismissed'` as a non-admin → `PERMISSION_DENIED`.
12. **Array Overflow DoS**: Creating `/studyNotes/n1` with `flashcards` array length > 30 → `PERMISSION_DENIED`.
