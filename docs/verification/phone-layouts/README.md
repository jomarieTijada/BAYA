# Phone layout correction — 23 November 2026

Implemented height-aware landscape layouts for the supplied screens:

- Profile setup uses two input columns in short landscape viewports.
- Confirmation dialogs use compact typography, decoration, spacing and buttons.
- Settings uses two columns, compact controls, and a shorter workspace header. Desktop settings also uses columns.
- Shared cards no longer let default padding override compact axis padding on web.
- Topic and assessment rows, module headings and footers fit the short landscape viewport. Horizontal module swiping remains available.
- Lesson reading panels use smaller typography, smaller mascot reservations and horizontal syllable examples. Approved lesson text is preserved.

Existing assessment navigation, persistence, pronunciation assets and handwriting logic were not changed by this pass. Portrait rotation guidance remains enabled.

## Verification

Browser checks use isolated Chrome profiles and real exported application pages. They do not modify the phone's learner database. Screenshots and browser-results.json record the tested states. Normal landscape layouts are checked for vertical scroll overflow at 568×320, 667×375, 844×390 and 1280×800. Tagalog is separately checked at 568×320. Confirmation is checked at 568×320. These checks cover independent-learner settings; long error messages, pending workspace requests, keyboard display and enlarged accessibility text retain scroll fallback rather than clipping content.

106 targeted tests across 11 suites passed. TypeScript and lint passed. The Android-user-agent orientation check passed all four checks: warning before introduction, automatic reveal in landscape, warning on return to portrait, and preserved story page on rotation.

The exported offline assets are served on port 8084, with USB reverse forwarding restored for the attached Android device. Close old BAYA tabs and reopen http://localhost:8084/ after the updated service worker is downloaded.
