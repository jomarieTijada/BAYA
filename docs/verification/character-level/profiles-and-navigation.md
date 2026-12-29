# BAYA profiles and character practice

## What changed

The header used to decrement the exercise index, clear the displayed mastery count and, at a topic boundary, call Expo Router with the previous topic and a writing index. The route accepted that index on entry. Android and web Back had no dedicated writing exit handler. Ordinary Next taps within a topic already used component state. The audit found no evidence that each Next tap pushed a browser entry.

The header and Android Back now exit to Lessons. A browser traversal already headed to Lessons can proceed directly when there is nothing to confirm. Other exits use the same activity decision, with a BAYA dialog for unsubmitted ink or an active check. The two arrows in the header change character within the topic. Revisiting a mastered character preserves the single unfinished checkpoint. A late recognition response cannot submit a new attempt or replace the new character’s feedback. A database write already underway can finish.

Vowels continue to base consonants. Base consonants, upper and lower kudlit, and cancellation forms retain their checkpoints. Completed review uses stored valid attempts and bypasses the completion award. Word practice already has an independent index, aborts outstanding work and exits to Lessons. Its preview, scoring and recognition models are unchanged.

## Profiles and ownership

- Learners can tap their dashboard avatar or the Profile tab. Name edits use the local learner repository and the existing name backup path where enabled. Six bundled icons are available as device-local avatars. The profile shows account details, completed lessons and topics, current topic, wallet stars and coins, achievements and active workspace names.
- Mentors can open Profile from the workspace account menu. The verified mentor record supplies the name and email. The avatar uses the initial from the stored name. Workspace names come from the existing owned-workspaces operation.
- Both roles use their existing settings and logout actions. Cached details are scoped by role and saved account owner. Learner data also requires the active local profile. A mentor must have opened the profile successfully online before offline viewing is available.
- The route and presentation components render the views and handle device events. Application services manage account checks, edits, sign-out, mastery, recognition invalidation and resume rules. SQLite repositories and the authenticated cloud gateway handle storage. No database migration or learner reset was required.
- The app and PWA allow rotation so BAYA’s existing route guard can allow portrait on profiles and character practice while continuing to guard landscape-only screens.

## Verification

TypeScript, Expo lint, the three-tier dependency check (415 sources, zero violations) and production web export passed. The generated service worker listed 482 assets. The two focused Jest runs passed 292 and 103 tests respectively, across 27 suites. They cover SQLite profile loading, edits, ownership, offline caching, role rejection, Android BackHandler, five writing topics, first and last characters, mastery gating, stale responses, duplicate attempts and rewards, and word practice.

The exported web app passed checks in desktop Chrome and in Chrome on a USB-connected Samsung SM-S911B running Android 17. Android Back was sent through ADB. The checks included clean and dirty Back, cancellation, confirmed exit, header Back, return from Home, Previous and Next, disabled progression, history length, canvas geometry, reloading the route, restored ink, avatar editing, Filipino labels and role redirects. Viewport checks included 390 × 844, 844 × 390, 768 × 1024 and 1050 × 680.

The test browser used isolated localhost origins, seeded SQLite records and simulated cloud sessions. The test seeded the prerequisite topics and two accepted attempts for the first vowel. It did not grade live handwriting on the phone. No live Supabase account, separately installed PWA, native APK or non-Chromium browser was tested. BAYA’s existing recognition runtime runs in the web app and PWA. No deployment was performed.

## Repeat the checks

Run the following in PowerShell with Node 22 and the project dependencies installed.

```powershell
Set-Location C:\BAYA\apps\mobile
npx tsc --noEmit
npm run lint
npm run check:architecture
npm test -- --maxWorkers=2 --silent 'profileService|learnerEntry|supabaseAdapter|activityResume|WritingPracticeScreen|WritingCanvas|WritingNavigation|writingLayout|LearnerHomeScreen|SettingsScreen|mentor/.+flows|useDialogBack|wordPractice|writingMastery|curriculumScreens|localization/.+core.test|rewards|characterForms'
npm test -- --runInBand --silent 'progress/.+progress.test|LandscapeGuard|orientationPolicy|recognitionPresentation|achievements.test|database.test'
$env:BAYA_WEB_OUTPUT_DIR = '../../.codex-tmp/profile-export'
npm run export:web -- --output-dir ../../.codex-tmp/profile-export
```

For a USB test, enable USB debugging and authorize this computer. Start the local server in the first terminal.

```powershell
Set-Location C:\BAYA
$env:BAYA_WEB_OUTPUT_DIR = '.codex-tmp/profile-export'
$env:BAYA_QA_PORT = '8580'
node scripts/serve-dist.mjs
```

Use a second terminal to open Chrome on the phone.

```powershell
adb devices
adb reverse tcp:8580 tcp:8580
adb shell am start -a android.intent.action.VIEW -d http://127.0.0.1:8580/ -p com.android.chrome
```

Sign in with a test learner who has unlocked handwriting. Earn both stars on the first character, advance, then revisit it. Confirm both stars remain. Advance again and draw a stroke. Press Android Back, cancel, then press Back again and confirm. Reopen the lesson and check that the stroke remains. Use the header Back arrow to repeat the exit. Open a completed topic and check that review leaves the wallet unchanged. Repeat in both orientations. Use a mentor test account separately to check the profile and workspace list.

Stop the server with Ctrl+C and remove the temporary USB forwarding rule.

```powershell
adb reverse --remove tcp:8580
```

## Files changed

The following paths are relative to `apps/mobile`. The list covers this work only and excludes generated builds, temporary test files and pre-existing workspace edits.

- [app/_layout.tsx](../../../apps/mobile/app/_layout.tsx)
- [app/learner/activities/[topicId].tsx](../../../apps/mobile/app/learner/activities/%5BtopicId%5D.tsx)
- [app/learner/profile.tsx](../../../apps/mobile/app/learner/profile.tsx)
- [app/mentor/profile.tsx](../../../apps/mobile/app/mentor/profile.tsx)
- [app.json](../../../apps/mobile/app.json)
- [application/characterActivities/writingSession.ts](../../../apps/mobile/application/characterActivities/writingSession.ts)
- [application/cloud/__tests__/supabaseAdapter.test.ts](../../../apps/mobile/application/cloud/__tests__/supabaseAdapter.test.ts)
- [application/cloud/cloudServices.ts](../../../apps/mobile/application/cloud/cloudServices.ts)
- [application/cloud/contracts.ts](../../../apps/mobile/application/cloud/contracts.ts)
- [application/cloud/learnerEntry.ts](../../../apps/mobile/application/cloud/learnerEntry.ts)
- [application/profile/__tests__/profileService.test.ts](../../../apps/mobile/application/profile/__tests__/profileService.test.ts)
- [application/profile/profileService.ts](../../../apps/mobile/application/profile/profileService.ts)
- [application/services/activityResumeService.ts](../../../apps/mobile/application/services/activityResumeService.ts)
- [data/cloud/gateway.ts](../../../apps/mobile/data/cloud/gateway.ts)
- [data/database/__tests__/activityResume.test.ts](../../../apps/mobile/data/database/__tests__/activityResume.test.ts)
- [presentation/components/learner/activity/ActivityHeader.tsx](../../../apps/mobile/presentation/components/learner/activity/ActivityHeader.tsx)
- [presentation/components/learner/home/LearnerHeader.tsx](../../../apps/mobile/presentation/components/learner/home/LearnerHeader.tsx)
- [presentation/components/learner/home/LearnerHomeScreen.tsx](../../../apps/mobile/presentation/components/learner/home/LearnerHomeScreen.tsx)
- [presentation/components/learner/LearnerActionMenu.tsx](../../../apps/mobile/presentation/components/learner/LearnerActionMenu.tsx)
- [presentation/components/learner/writing/__tests__/WritingPracticeScreen.recognition.test.tsx](../../../apps/mobile/presentation/components/learner/writing/__tests__/WritingPracticeScreen.recognition.test.tsx)
- [presentation/components/learner/writing/CharacterNavigation.tsx](../../../apps/mobile/presentation/components/learner/writing/CharacterNavigation.tsx)
- [presentation/components/learner/writing/CharacterReferenceCard.tsx](../../../apps/mobile/presentation/components/learner/writing/CharacterReferenceCard.tsx)
- [presentation/components/learner/writing/recognitionPresentation.ts](../../../apps/mobile/presentation/components/learner/writing/recognitionPresentation.ts)
- [presentation/components/learner/writing/useWritingExit.ts](../../../apps/mobile/presentation/components/learner/writing/useWritingExit.ts)
- [presentation/components/learner/writing/WritingNavigation.tsx](../../../apps/mobile/presentation/components/learner/writing/WritingNavigation.tsx)
- [presentation/components/learner/writing/WritingPracticeLayout.tsx](../../../apps/mobile/presentation/components/learner/writing/WritingPracticeLayout.tsx)
- [presentation/components/learner/writing/WritingPracticeScreen.tsx](../../../apps/mobile/presentation/components/learner/writing/WritingPracticeScreen.tsx)
- [presentation/components/mentor/MentorActionMenu.tsx](../../../apps/mobile/presentation/components/mentor/MentorActionMenu.tsx)
- [presentation/components/mentor/WorkspaceScreens.tsx](../../../apps/mobile/presentation/components/mentor/WorkspaceScreens.tsx)
- [presentation/components/profile/ProfileScreen.tsx](../../../apps/mobile/presentation/components/profile/ProfileScreen.tsx)
- [presentation/hooks/useDialogBack.ts](../../../apps/mobile/presentation/hooks/useDialogBack.ts)
- [presentation/localization/en.ts](../../../apps/mobile/presentation/localization/en.ts)
- [presentation/localization/tl.ts](../../../apps/mobile/presentation/localization/tl.ts)
- [presentation/resume/ActivityResumeBoundary.tsx](../../../apps/mobile/presentation/resume/ActivityResumeBoundary.tsx)
- [public/manifest.json](../../../apps/mobile/public/manifest.json)
- [test-utils/sqlite.ts](../../../apps/mobile/test-utils/sqlite.ts)

This report is stored at `docs/verification/character-level/profiles-and-navigation.md`.
