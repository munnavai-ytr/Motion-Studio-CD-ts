# Motion Studio

Mobile-first AI motion graphics video studio in the browser.

## Architecture Overview (Phase 1 Foundation)

- **Design System**: Quiet Graphite (`#111412` dark canvas / `#F7F8F5` light canvas, single lime-olive accent `#B8E36B` / `#567B20`, Inter + Noto Sans Bengali typography).
- **Storage Split**:
  - **On-device (Browser)**: Reference videos, voice recordings, projects, generated videos, version history, personal Skills (IndexedDB), and Gemini API keys (Web Crypto AES-GCM encrypted locally, never sent to our backend).
  - **Firebase (Auth + Cloud Firestore)**: Google Sign-In, user profiles, admin role records, published templates, official Skills, user reports, and saved template IDs.

## Firestore Security Rules (Plain-English Guide)

Our `firestore.rules` file follows a **deny-by-default** security model:

1. **Global Catch-All (`/{document=**}`)**: Every collection and document not explicitly listed below is blocked from all reads and writes.
2. **User Profiles (`/users/{userId}`)**:
   - Only the signed-in owner whose Firebase UID matches `{userId}` can read (`get`), create, update, or delete their own profile.
   - Listing all users is disabled (`list: if false`) so user emails and profiles cannot be scraped.
   - Profile writes require a verified email, server-validated timestamps (`request.time`), and strict field allowlisting (users cannot attach `role` or `isAdmin` fields to themselves).
3. **Saved Template IDs (`/users/{userId}/savedTemplates/{templateId}`)**:
   - Strictly private to the owner (`request.auth.uid == userId`).
   - Users can only bookmark a template if their user profile exists and the target template is currently `published`.
4. **Admin Role Records (`/admins/{userId}`)**:
   - Read-only for clients (`get` allowed only for your own UID so the app can check if you are an admin; `list` is blocked).
   - Client writes (`create`, `update`, `delete`) are completely disabled—admins can only be added or removed manually in the Firebase Console.
5. **Templates (`/templates/{templateId}`) & Official Skills (`/officialSkills/{skillId}`)**:
   - Publicly readable (`get` and `list`) **only** when `status == "published"`. Draft and unpublished items are visible only to admins.
   - Only verified admins (whose UID exists in `/admins/{uid}`) can create, edit, publish, unpublish, or delete templates and Official Skills. Templates must reference an existing Official Skill.
6. **Reports (`/reports/{reportId}`)**:
   - Any verified signed-in user can submit a new report (`create`) against an existing template or Official Skill, provided `reporterUid` matches their own UID and `status` starts as `"open"`.
   - Only admins can read (`get`, `list`), update report status, or delete reports.

## Admin Bootstrap (Manual Firebase Console Steps)

1. Sign in to Motion Studio with your Google account.
2. Open **Profile → Settings → Account** and tap **Copy my user ID**.
3. Open your Firebase Console → **Firestore Database** (database ID: `ai-studio-motionstudio-bd406cc1-f9d1-4025-ab18-264472ae5987`).
4. Create a collection named `admins` (if it does not exist yet).
5. Add a document whose **Document ID** is your copied User ID, with field `uid` (string) set to your copied User ID (and optionally `email` string).
6. Reload `/admin` in Motion Studio—you will now have access to the Admin workspace.
