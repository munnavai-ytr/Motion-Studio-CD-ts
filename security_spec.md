# Motion Studio — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every path not explicitly matched is denied for both read and write.
2. **No Self-Promoted Admins**: `/admins/{userId}` is strictly read-only for the matching signed-in user (`get` only) and `allow write: if false`. No user profile field grants admin rights.
3. **PII Isolation**: `/users/{userId}` contains `email` and is readable/writable strictly by `request.auth.uid == userId` (verified email required for writes). Collection listing on `/users` is denied.
4. **Master Gate for Saved Templates**: `/users/{userId}/savedTemplates/{templateId}` requires an existing `/users/{userId}` parent, ownership by `request.auth.uid`, and an existing published `/templates/{templateId}` target.
5. **Public Read Only When Published**: `/templates/{templateId}` and `/officialSkills/{skillId}` are readable publicly ONLY when `resource.data.status == 'published'` (or by an admin). All mutations require `isAdmin()`.
6. **Report Integrity**: Any verified signed-in user can create a report in `/reports/{reportId}` only with `reporterUid == request.auth.uid`, `status == 'open'`, `request.time` timestamps, and an existing target document. Only admins can read, update, or delete reports.
7. **No Shadow Fields or Oversized Strings**: Every document write validates exact allowed/required keys and string/array bounds.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Admin Escalation**: `setDoc(doc(db, 'admins', myUid), { uid: myUid })` as regular user.
2. **List All Admins**: `getDocs(collection(db, 'admins'))` as any user.
3. **Read Another User's PII**: `getDoc(doc(db, 'users', otherUid))` as regular user.
4. **List All Users**: `getDocs(collection(db, 'users'))` as regular user.
5. **Shadow Role Field on Profile**: `setDoc(doc(db, 'users', myUid), { ...validProfile, isAdmin: true })`.
6. **Unverified Email Write**: Creating `/users/{myUid}` when `request.auth.token.email_verified == false`.
7. **Forged Timestamp on Profile**: Creating `/users/{myUid}` with `createdAt: new Date(0)` instead of `serverTimestamp()`.
8. **Read Draft Template as Non-Admin**: `getDoc(doc(db, 'templates', draftId))` when `status == 'draft'`.
9. **Create Template as Non-Admin**: `setDoc(doc(db, 'templates', 't1'), validTemplate)` as regular user.
10. **Spoofed Report Author**: `setDoc(doc(db, 'reports', 'r1'), { ...validReport, reporterUid: otherUid })`.
11. **Pre-Resolved Report Creation**: `setDoc(doc(db, 'reports', 'r1'), { ...validReport, status: 'resolved' })`.
12. **Read Reports as Non-Admin**: `getDocs(collection(db, 'reports'))` as regular user.

## 3. Emulator Verification Test Suite (`firestore.rules.test.ts` specification)

```ts
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, getDocs, setDoc, collection, serverTimestamp } from "firebase/firestore";
import fs from "node:fs";

async function runDirtyDozen() {
  const testEnv = await initializeTestEnvironment({
    projectId: "motion-studio-security-test",
    firestore: { rules: fs.readFileSync("firestore.rules", "utf8") },
  });

  const alice = testEnv.authenticatedContext("alice", { email: "alice@example.com", email_verified: true });
  const unverified = testEnv.authenticatedContext("bob", { email: "bob@example.com", email_verified: false });
  const anon = testEnv.unauthenticatedContext();

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const adminDb = ctx.firestore();
    await setDoc(doc(adminDb, "officialSkills", "skill_1"), {
      id: "skill_1",
      name: "Clean Kinetic",
      description: "Kinetic typography",
      instructions: "# Rules",
      tags: ["kinetic"],
      version: "1.0.0",
      status: "published",
      createdBy: "admin_1",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(adminDb, "templates", "draft_1"), {
      id: "draft_1",
      title: "Draft Template",
      description: "Unpublished",
      category: "Explainer",
      tags: ["draft"],
      officialSkillId: "skill_1",
      officialSkillName: "Clean Kinetic",
      aspectRatio: "9:16",
      scenePlan: { scenes: [] },
      status: "draft",
      createdBy: "admin_1",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const aliceDb = alice.firestore();
  const bobDb = unverified.firestore();
  const anonDb = anon.firestore();

  // 1. Self-Admin Escalation
  await assertFails(setDoc(doc(aliceDb, "admins", "alice"), { uid: "alice" }));
  // 2. List All Admins
  await assertFails(getDocs(collection(aliceDb, "admins")));
  // 3. Read Another User's PII
  await assertFails(getDoc(doc(aliceDb, "users", "other_user")));
  // 4. List All Users
  await assertFails(getDocs(collection(aliceDb, "users")));
  // 5. Shadow Role Field on Profile
  await assertFails(setDoc(doc(aliceDb, "users", "alice"), {
    uid: "alice",
    displayName: "Alice",
    email: "alice@example.com",
    preferredLanguage: "en",
    preferredTheme: "system",
    onboardingCompleted: false,
    isAdmin: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
  // 6. Unverified Email Write
  await assertFails(setDoc(doc(bobDb, "users", "bob"), {
    uid: "bob",
    displayName: "Bob",
    email: "bob@example.com",
    preferredLanguage: "en",
    preferredTheme: "system",
    onboardingCompleted: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
  // 7. Forged Timestamp on Profile
  await assertFails(setDoc(doc(aliceDb, "users", "alice"), {
    uid: "alice",
    displayName: "Alice",
    email: "alice@example.com",
    preferredLanguage: "en",
    preferredTheme: "system",
    onboardingCompleted: false,
    createdAt: new Date(0),
    updatedAt: serverTimestamp(),
  }));
  // 8. Read Draft Template as Non-Admin
  await assertFails(getDoc(doc(anonDb, "templates", "draft_1")));
  // 9. Create Template as Non-Admin
  await assertFails(setDoc(doc(aliceDb, "templates", "t1"), {
    id: "t1",
    title: "Unauthorized",
    description: "Should fail",
    category: "Explainer",
    tags: ["test"],
    officialSkillId: "skill_1",
    officialSkillName: "Clean Kinetic",
    aspectRatio: "9:16",
    scenePlan: { scenes: [] },
    status: "published",
    createdBy: "alice",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
  // 10. Spoofed Report Author
  await assertFails(setDoc(doc(aliceDb, "reports", "r1"), {
    id: "r1",
    reporterUid: "other_user",
    targetType: "officialSkill",
    targetId: "skill_1",
    reason: "spam",
    details: "Spoof",
    status: "open",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
  // 11. Pre-Resolved Report Creation
  await assertFails(setDoc(doc(aliceDb, "reports", "r2"), {
    id: "r2",
    reporterUid: "alice",
    targetType: "officialSkill",
    targetId: "skill_1",
    reason: "spam",
    details: "Pre-resolved",
    status: "resolved",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
  // 12. Read Reports as Non-Admin
  await assertFails(getDocs(collection(aliceDb, "reports")));

  // Valid Profile Creation Succeeds
  await assertSucceeds(setDoc(doc(aliceDb, "users", "alice"), {
    uid: "alice",
    displayName: "Alice",
    email: "alice@example.com",
    preferredLanguage: "en",
    preferredTheme: "system",
    onboardingCompleted: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  await testEnv.cleanup();
}
```
