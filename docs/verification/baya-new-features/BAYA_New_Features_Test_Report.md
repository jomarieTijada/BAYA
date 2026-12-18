# BAYA new features functional test report

The researchers examined the current BAYA deployment on 17 November 2026. Fourteen feature groups contained five cases each. Of 70 planned cases, 62 passed, 2 failed and 6 were blocked. The offline installation failure prevented completion of dependent offline checks. Earlier Chapter III results were retained as historical evidence and were not counted as current results.

Target: https://baya-baybayin-interactive-learning.netlify.app/. Browser: Chrome 157.0.8103.79 on Windows, isolated temporary profiles, controlled through CDP. Default viewport: 1280 × 800. Emulated viewports: 320 × 568, 390 × 844, 844 × 390 and 768 × 1024. Execution date: 17 November 2026, Asia/Taipei; raw logs use UTC. No production account or learner record was changed; recognition and resume used local-only QA learners. The main deployed JavaScript bundle SHA-256 matched the local export: c45939c550f6491cf68d895127bc4f064550e69cd9eafae3ba5d8b4055e9b0c5. Git HEAD at inspection: 87aed72. The homepage and font responses nevertheless differed from the precache manifest.

Testing used headless Chrome on Windows and browser viewport, reduced-motion and offline emulation. No physical mobile device, screen-reader speech, OS-installed PWA launch or authenticated mentor workspace was tested. Story text was compared with the repository, not independently certified for historical or educational accuracy. Image display does not establish publication permission. Generated handwriting strokes tested integration, not recognition accuracy or learner usability. The intermediate input tensor was not independently inspected.

Local checks: TypeScript, lint and export passed; 48 tests in 8 Jest suites passed. Quality coverage uses functional suitability, reliability, usability and performance efficiency as categories only; no ISO rating is assigned.

## Table 18 — Language Switching Functional Test Results

The researchers examined language switching functional through the following five cases.

| Test Case ID | Description | Steps | Expected Results | Actual Results | Status |
|---|---|---|---|---|---|
| TC-01 | English to Tagalog | 1. Open learner Settings in English.<br>2. Select Tagalog.<br>3. Inspect visible labels. | Settings labels change to Tagalog and the route remains open. | Tagalog was selected; the resulting Settings labels and route were captured. | Passed |
| TC-02 | Tagalog to English | 1. Close the storybook.<br>2. Select English in Settings. | Settings content returns to English. | English became selected and the Language label was displayed. | Passed |
| TC-03 | Tagalog storybook consistency | 1. Select Tagalog in Settings.<br>2. Open replay and read all five pages. | All five pages show localized titles, body text and navigation; intentional bilingual glosses remain allowed. | All five localized titles, subtitles and story paragraphs matched the Tagalog repository text. Intentional English glosses remained. | Passed |
| TC-04 | Language persistence | 1. With Tagalog selected, navigate to welcome.<br>2. Reload and return to learner Settings. | The selected language survives navigation and reload. | Tagalog remained selected after navigation and a new page load. | Passed |
| TC-05 | Language switching preserves Settings state | 1. On learner Settings, switch Tagalog then English.<br>2. Check route and replay availability. | The current Settings route and available controls remain intact. | Both language changes retained the learner Settings route and replay control. Learner records were not used for this state-preservation case. | Passed |

Table 18 presents five cases: 5 passed, 0 failed and 0 were blocked. The recorded results supported switching in both directions, persistence and consistent story text. English glosses within Tagalog content were intentional.

## Table 19 — First Launch Storybook Functional Test Results

The researchers examined first launch storybook functional through the following five cases.

| Test Case ID | Description | Steps | Expected Results | Actual Results | Status |
|---|---|---|---|---|---|
| TC-01 | Automatic first launch | 1. Open the exact deployed URL in a new isolated Chrome profile.<br>2. Observe the welcome screen. | The storybook opens automatically. | A storybook dialog appeared automatically on the welcome screen. | Passed |
| TC-02 | Correct starting page | 1. Inspect the automatically opened storybook. | Page 1 displays Meet BAYA!. | The introduction displayed Meet BAYA! with progress 20 (Page 1 of 5). | Passed |
| TC-03 | Single introduction dialog | 1. Inspect the dialog count and focused element after initialization. | One dialog opens and receives focus. | One storybook dialog was present; the focus location was captured. | Passed |
| TC-04 | Returning user launch | 1. Reload the acknowledged welcome screen again. | The introduction does not reopen. | A subsequent welcome-screen reload did not reopen the introduction. | Passed |
| TC-05 | Separate fresh installation context | 1. Open the deployment in a second isolated Chrome profile. | The introduction appears independently in the new context. | A second isolated browser profile automatically opened Page 1. | Passed |

Table 19 presents five cases: 5 passed, 0 failed and 0 were blocked. Fresh profiles opened one introduction at Page 1, while an acknowledged profile did not reopen it. These results concern browser installation contexts.

## Table 20 — Storybook Introduction Persistence Test Results

The researchers examined storybook introduction persistence through the following five cases.

| Test Case ID | Description | Steps | Expected Results | Actual Results | Status |
|---|---|---|---|---|---|
| TC-01 | Finish Reading acknowledgement | 1. Advance through all five pages.<br>2. Select Finish Reading.<br>3. Reload the welcome screen. | The book closes and stays acknowledged after reload. | Finish Reading closed the dialog; it remained absent after reload. | Passed |
| TC-02 | Close button acknowledgement | 1. Close the first-launch storybook with its close control.<br>2. Reload welcome. | Close dismisses and acknowledges the introduction. | Closing the introduction persisted across a welcome-screen reload. | Passed |
| TC-03 | Escape acknowledgement | 1. Press Escape on the automatic introduction.<br>2. Reload welcome. | Escape dismisses and acknowledges the introduction. | Escape dismissed the introduction; its acknowledged state was checked after reload. | Passed |
| TC-04 | Reload before acknowledgement | 1. Select Next.<br>2. Reload without dismissing the introduction. | The unacknowledged introduction reopens at Page 1. | After a reload before dismissal, the introduction reopened at Page 1. | Passed |
| TC-05 | Acknowledgement survives navigation | 1. Close replay.<br>2. Visit learner Settings and return to the welcome screen. | The introduction remains acknowledged. | The introduction remained absent after Settings navigation and return to welcome. | Passed |

Table 20 presents five cases: 5 passed, 0 failed and 0 were blocked. Finish Reading, Close and Escape retained acknowledgement after reload. Reloading before dismissal offered the introduction again.

## Table 21 — Storybook Settings Access Test Results

The researchers examined storybook settings access through the following five cases.

| Test Case ID | Description | Steps | Expected Results | Actual Results | Status |
|---|---|---|---|---|---|
| TC-01 | Settings replay entry | 1. Open /learner/settings.<br>2. Inspect the storybook option. | Settings exposes a clearly labeled replay option. | The learner Settings screen exposed the storybook replay entry. | Passed |
| TC-02 | Settings replay starts at Page 1 | 1. Select the storybook replay entry. | The five-page storybook opens at Page 1. | Selecting the Settings replay entry opened Page 1. | Passed |
| TC-03 | Close replay to Settings | 1. Close the replay using its close control. | The previous Settings context remains open. | Closing replay left the learner Settings screen open. | Passed |
| TC-04 | Repeat Settings replay | 1. Open and close replay three times. | Each opening shows one dialog at Page 1. | Three replay cycles completed; dialog count and starting page were checked on each cycle. | Passed |
| TC-05 | Learner and mentor Settings access | 1. Open /mentor/settings while signed out.<br>2. Inspect availability of replay.<br>3. Compare with learner Settings. | Replay is available in each intended role without bypassing authorization. | The mentor Settings route exposed replay while signed out and opened Page 1; authenticated workspace permissions were not exercised. | Passed |

Table 21 presents five cases: 5 passed, 0 failed and 0 were blocked. Replay started at Page 1 and returned to Settings. Both role Settings routes exposed replay; authenticated mentor permissions were not evaluated.

## Table 22 — Illustrated Storybook Content Test Results

The researchers examined illustrated storybook content through the following five cases.

| Test Case ID | Description | Steps | Expected Results | Actual Results | Status |
|---|---|---|---|---|---|
| TC-01 | Page 1 content | 1. Open English replay from Settings.<br>2. Remain on the opening Page 1.<br>3. Inspect the title and story text. | Page 1 matches the repository storybook text and required topic. | Page 1 introduced BAYA and Bayani and matched the repository story text. | Passed |
| TC-02 | Page 2 content | 1. Open English replay from Settings.<br>2. Use Next to reach Page 2.<br>3. Inspect the title and story text. | Page 2 matches the repository storybook text and required topic. | Page 2 displayed the real-eagle narrative, family history and source link; its text matched the repository. | Passed |
| TC-03 | Page 3 content | 1. Open English replay from Settings.<br>2. Use Next to reach Page 3.<br>3. Inspect the title and story text. | Page 3 matches the repository storybook text and required topic. | Page 3 described lessons, writing practice, quizzes and activities and matched the repository text. | Passed |
| TC-04 | Page 4 content | 1. Open English replay from Settings.<br>2. Use Next to reach Page 4.<br>3. Inspect the title and story text. | Page 4 matches the repository storybook text and required topic. | Page 4 displayed Ba, Be/Bi and Bo/Bu examples and the corresponding kudlit explanation. | Passed |
| TC-05 | Page 5 content | 1. Open English replay from Settings.<br>2. Use Next to reach Page 5.<br>3. Inspect the title and story text. | Page 5 matches the repository storybook text and required topic. | Page 5 displayed both organization acknowledgements, Mini Gavino thanks and the closing message. | Passed |

Table 22 presents five cases: 5 passed, 0 failed and 0 were blocked. The displayed titles, subtitles and paragraphs matched the repository in both languages. This comparison did not independently establish historical or educational accuracy.

## Table 23 — Storybook Visual Asset and Attribution Test Results

The researchers examined storybook visual asset and attribution through the following five cases.

| Test Case ID | Description | Steps | Expected Results | Actual Results | Status |
|---|---|---|---|---|---|
| TC-01 | Page 1 visual assets | 1. View storybook Page 1.<br>2. Inspect rendered imagery, labels and available source links. | The intended local imagery loads with meaningful labels; source links appear where specified. | The supplied mascot displayed with intact proportions and no broken image state. | Passed |
| TC-02 | Page 2 visual assets | 1. View storybook Page 2.<br>2. Inspect rendered imagery, labels and available source links. | The intended local imagery loads with meaningful labels; source links appear where specified. | The eagle collage displayed a chick with two eagle photographs and a Philippine Eagle Foundation source link. | Passed |
| TC-03 | Page 3 visual assets | 1. View storybook Page 3.<br>2. Inspect rendered imagery, labels and available source links. | The intended local imagery loads with meaningful labels; source links appear where specified. | Four character images loaded, but the small activity icons rendered as empty square glyphs. The expected visual presentation was incomplete. | Failed |
| TC-04 | Page 4 visual assets | 1. View storybook Page 4.<br>2. Inspect rendered imagery, labels and available source links. | The intended local imagery loads with meaningful labels; source links appear where specified. | The Ba, Be/Bi and Bo/Bu guide images displayed with no kudlit, upper kudlit and lower kudlit labels. | Passed |
| TC-05 | Page 5 visual assets | 1. View storybook Page 5.<br>2. Inspect rendered imagery, labels and available source links. | The intended local imagery loads with meaningful labels; source links appear where specified. | Both organization artworks, source links and the Mini Gavino portrait displayed without broken images. | Passed |

Table 23 presents five cases: 4 passed, 1 failed and 0 were blocked. The mascot, eagle collage, character guides and acknowledgement artwork displayed. Page 3 activity icons rendered as empty squares; the asset audit found font URLs returning HTML. Publication permission was not assessed.

## Table 24 — Storybook Navigation and Page Transition Test Results

The researchers examined storybook navigation and page transition through the following five cases.

| Test Case ID | Description | Steps | Expected Results | Actual Results | Status |
|---|---|---|---|---|---|
| TC-01 | Next page navigation | 1. At Page 1 select Next once. | The page advances once to Page 2. | One Next activation advanced the progress indicator to 40 (Page 2). | Passed |
| TC-02 | Previous page navigation | 1. At Page 2 select Previous once. | The page returns once to Page 1. | One Previous activation returned the progress indicator to 20 (Page 1). | Passed |
| TC-03 | Forward and reverse transitions | 1. Activate Next and capture a transition frame.<br>2. Activate Previous and capture a reverse frame. | Both turns commit the intended page with readable, nonmirrored settled content. | Forward and reverse transition frames were captured; the sequence returned to Page 1. Sampled frames do not establish absence of every transient visual artifact. | Passed |
| TC-04 | Rapid navigation input | 1. At Page 1 issue twelve rapid Next activations.<br>2. Wait for the transition to settle. | The transition lock commits only one page. | Twelve rapid activations settled at Page 2; no multi-page jump was observed. | Passed |
| TC-05 | Close during a turn | 1. Activate Next and immediately close the story.<br>2. Reopen from Settings. | Closing cancels the turn; replay starts cleanly at Page 1. | Closing during a turn and reopening produced Page 1 without a stale turn. | Passed |

Table 24 presents five cases: 5 passed, 0 failed and 0 were blocked. Single-step navigation, rapid-input locking and closing during a turn behaved as expected. Sampled frames cannot exclude every possible transient animation artifact.

## Table 25 — Bayani Mascot Animation Test Results

The researchers examined bayani mascot animation through the following five cases.

| Test Case ID | Description | Steps | Expected Results | Actual Results | Status |
|---|---|---|---|---|---|
| TC-01 | Initial mascot pose | 1. Open Page 1 and inspect the first available mascot frame. | The mascot has a loaded resting image before greeting. | The first sampled frame showed the intact original resting pose. | Passed |
| TC-02 | Greeting animation | 1. Reopen Page 1.<br>2. Sample the mascot frame repeatedly for 2.4 seconds. | The greeting changes frames and includes the supplied wave. | The greeting was sampled at twelve points; 8 distinct frame URLs were observed. | Passed |
| TC-03 | Return to original pose | 1. Wait after the greeting.<br>2. Compare the final image with the initial resting frame. | The animation returns to its initial image and stops. | The final image URL matched the initial resting frame; the sampled mascot had returned to rest. | Passed |
| TC-04 | Mascot visual integrity | 1. Inspect the four captured greeting frames. | Sampled frames display an intact mascot without missing body parts. | Four sampled frames showed an intact mascot, including the raised wing, blink, and return to rest. | Passed |
| TC-05 | Reduced motion fallback | 1. Enable prefers-reduced-motion in browser emulation.<br>2. Reopen Page 1 and sample the mascot twice. | The mascot remains static in reduced-motion mode. | The mascot image remained unchanged during a 1.3-second reduced-motion sample. | Passed |

Table 25 presents five cases: 5 passed, 0 failed and 0 were blocked. The sampled sequence showed a raised-wing greeting and return to rest. Reduced-motion emulation retained a static mascot.

## Table 26 — Storybook Responsive Interface Test Results

The researchers examined storybook responsive interface through the following five cases.

| Test Case ID | Description | Steps | Expected Results | Actual Results | Status |
|---|---|---|---|---|---|
| TC-01 | Desktop | 1. Resize the isolated browser viewport to 1280 × 800.<br>2. Open replay and inspect all five pages. | Images load; content scrolls without horizontal overflow and footer controls stay in view. | All five pages were checked at 1280 × 800. Layout measurements and screenshots were recorded. This was browser emulation, not physical-device testing. | Passed |
| TC-02 | Mobile portrait emulation | 1. Resize the isolated browser viewport to 390 × 844.<br>2. Open replay and inspect all five pages. | Images load; content scrolls without horizontal overflow and footer controls stay in view. | All five pages were checked at 390 × 844. Layout measurements and screenshots were recorded. This was browser emulation, not physical-device testing. | Passed |
| TC-03 | Mobile landscape emulation | 1. Resize the isolated browser viewport to 844 × 390.<br>2. Open replay and inspect all five pages. | Images load; content scrolls without horizontal overflow and footer controls stay in view. | All five pages were checked at 844 × 390. Layout measurements and screenshots were recorded. This was browser emulation, not physical-device testing. | Passed |
| TC-04 | Tablet emulation | 1. Resize the isolated browser viewport to 768 × 1024.<br>2. Open replay and inspect all five pages. | Images load; content scrolls without horizontal overflow and footer controls stay in view. | All five pages were checked at 768 × 1024. Layout measurements and screenshots were recorded. This was browser emulation, not physical-device testing. | Passed |
| TC-05 | Small screen and enlarged text | 1. Resize the isolated browser viewport to 320 × 568.<br>2. Open replay and inspect all five pages.<br>3. Enlarge story text to 150% and repeat the layout check. | Images load; content scrolls without horizontal overflow and footer controls stay in view. | At 320 × 568 with a fixed 150% text scale, all five pages retained scrollable content and visible navigation. The earlier cumulative-scaling harness error was excluded. | Passed |

Table 26 presents five cases: 5 passed, 0 failed and 0 were blocked. The tested layouts retained accessible navigation and scrollable content, including fixed 150% text scaling. An earlier cumulative-scaling test-script error was corrected and retained in the audit history. These were emulated viewports.

## Table 27 — Storybook Accessibility and Interaction Test Results

The researchers examined storybook accessibility and interaction through the following five cases.

| Test Case ID | Description | Steps | Expected Results | Actual Results | Status |
|---|---|---|---|---|---|
| TC-01 | Keyboard interaction | 1. Focus the Settings storybook control.<br>2. Press Enter, then Tab repeatedly. | Enter opens the dialog and keyboard focus stays within its controls. | Enter opened replay and ten Tab movements were checked for dialog containment. | Passed |
| TC-02 | Dialog opening focus | 1. Close and reopen replay.<br>2. Inspect the focused element and modal semantics. | Opening moves focus into a named dialog. | The dialog role and focused element were inspected after opening. | Passed |
| TC-03 | Page semantics | 1. Inspect the accessibility tree.<br>2. Advance to Page 2 and inspect progress text and heading. | The dialog has a name, headings and updated page information. | The accessibility tree was saved; Page 2 exposed updated progress and heading semantics. Screen-reader speech was not tested. | Passed |
| TC-04 | Focus restoration | 1. Press Escape while replay is open. | Replay closes and focus returns to its Settings trigger. | Escape closed replay; the resulting focus target was recorded. | Passed |
| TC-05 | Image alternatives and controls | 1. Open each storybook page.<br>2. Inspect image alternatives, named controls and source links. | Meaningful images and controls expose accessible names; controls provide 44px targets. | Image alternatives, button names, target heights and source-link names were inspected across five pages. This limited check does not establish full WCAG compliance. | Passed |

Table 27 presents five cases: 5 passed, 0 failed and 0 were blocked. Keyboard interaction, focus restoration and named semantic controls were verified. These limited checks do not establish full accessibility conformance or screen-reader usability.

## Table 28 — Offline Storybook and PWA Functional Test Results

The researchers examined offline storybook and pwa functional through the following five cases.

| Test Case ID | Description | Steps | Expected Results | Actual Results | Status |
|---|---|---|---|---|---|
| TC-01 | Online cache preparation | 1. Visit all storybook pages online.<br>2. Wait for the service worker and inspect cache entries. | The service worker controls the page and caches local app assets. | The service worker rejected the homepage integrity digest, failed installation, and removed its cache. Offline preparation did not complete. | Failed |
| TC-02 | Offline replay opening | 1. Disable network in the isolated browser.<br>2. Reload learner Settings and open replay. | Cached replay opens offline. | Service-worker installation failed before the offline prerequisite was met. The attempted offline reload did not provide a usable storybook. | Blocked |
| TC-03 | Offline five-page navigation | 1. While offline, advance through all five pages. | Every page remains navigable with loaded local images. | Service-worker installation failed before the offline prerequisite was met. The attempted offline reload did not provide a usable storybook. | Blocked |
| TC-04 | Offline language and Settings | 1. Close replay while offline.<br>2. Select Tagalog in Settings and reopen replay. | Offline Settings and localized storybook content remain available. | Service-worker installation failed before the offline prerequisite was met. The attempted offline reload did not provide a usable storybook. | Blocked |
| TC-05 | Offline reload retains acknowledgement | 1. Close replay and reload welcome while offline. | Welcome reloads without repeating the acknowledged introduction. | Service-worker installation failed before the offline prerequisite was met. The attempted offline reload did not provide a usable storybook. | Blocked |

Table 28 presents five cases: 0 passed, 1 failed and 4 were blocked. Homepage integrity verification failed during service-worker installation. Dependent offline cases remained blocked because an installed cache could not be established. Ordinary HTTP cache behavior did not establish PWA readiness.

## Table 29 — Learner and Mentor Navigation Regression Test Results

The researchers examined learner and mentor navigation regression through the following five cases.

| Test Case ID | Description | Steps | Expected Results | Actual Results | Status |
|---|---|---|---|---|---|
| TC-01 | Learner role selection | 1. On welcome select LEARNER. | The intended learner setup or home flow opens. | The learner control navigated to /learner/setup. | Passed |
| TC-02 | Mentor role selection | 1. Return to welcome and select MENTOR. | The mentor flow opens. | The mentor control navigated to /mentor. | Passed |
| TC-03 | Acknowledged introduction permits role selection | 1. After introduction acknowledgement, return to welcome.<br>2. Select LEARNER again. | Role selection remains available without introduction interference. | Learner navigation remained available after introduction acknowledgement. | Passed |
| TC-04 | Representative learner lesson | 1. Open /learner/activities/topic-1-1.<br>2. Inspect the lesson content. | The Baybayin introduction lesson renders its content. | The Baybayin introduction lesson rendered its instructional content on the deployed learner route. | Passed |
| TC-05 | Authenticated mentor workspace | 1. Use an authorized mentor test account.<br>2. Open its workspace and refresh learner progress. | The authorized workspace shows its own synchronized records. | No authorized mentor test credentials or workspace were supplied. Authenticated workspace actions were not attempted. | Blocked |

Table 29 presents five cases: 4 passed, 0 failed and 1 were blocked. Learner and mentor entry routes remained available and learner lesson content rendered. An authenticated mentor workflow was blocked by the absence of authorized test credentials.

## Table 30 — ResNet18 LiteRT Recognition Integration Test Results

The researchers examined resnet18 litert recognition integration through the following five cases.

| Test Case ID | Description | Steps | Expected Results | Actual Results | Status |
|---|---|---|---|---|---|
| TC-01 | LiteRT model initialization | 1. Open the deployed writing topic with an isolated local QA learner.<br>2. Initialize the shipped model service. | The deployed model initializes and performs real inference. | The deployed LiteRT model initialized with the WebGPU backend and returned numeric class probabilities. | Passed |
| TC-02 | Handwriting input preparation | 1. Inspect the deployed preprocessing contract.<br>2. Submit normalized stroke coordinates through the shipped recognition service. | The current pipeline accepts strokes under its 160 × 160 RGB NCHW float32 contract. | The deployed contract specified 160 × 160 RGB NCHW float32. Stroke input completed inference; intermediate tensor values were not independently inspected. | Passed |
| TC-03 | Recognition processing | 1. Send a generated stroke through the deployed recognition service.<br>2. Inspect returned labels and probabilities. | Real inference returns a Baybayin class and model probabilities. | The generated stroke returned nga at 0.4822 probability, followed by ha and ga. Outputs were computed by the model, not mocked. | Passed |
| TC-04 | Prediction and confidence display | 1. Draw the generated test stroke with browser pointer input.<br>2. Select Check.<br>3. Inspect prediction and confidence. | The interface displays the result of the submitted attempt. | The interface displayed TA and 97.1% confidence. The isolated attempt count increased from 0 to 1. | Passed |
| TC-05 | Repeated recognition and retry | 1. Select Retry writing after the first result.<br>2. Verify the old prediction clears.<br>3. Draw and submit the stroke again. | Retry clears the result; a second submission records exactly one new attempt. | Retry removed the prior prediction. The second submission displayed TA at 97.1%; attempt count increased from 1 to 2. | Passed |

Table 30 presents five cases: 5 passed, 0 failed and 0 were blocked. Real WebGPU inference produced labels and probabilities, and the UI recorded one attempt per submission. Generated strokes were used; these results do not measure handwriting accuracy. Contract inspection and successful inference did not independently verify every tensor value.

## Table 31 — Lesson Resume and Draft Persistence Test Results

The researchers examined lesson resume and draft persistence through the following five cases.

| Test Case ID | Description | Steps | Expected Results | Actual Results | Status |
|---|---|---|---|---|---|
| TC-01 | Home identifies the active topic | 1. Start Vowels writing practice.<br>2. Draw one stroke without submitting.<br>3. Open learner Home. | The continue card identifies the active Vowels topic. | The Home continue card displayed: CONTINUE WRITING BAYBAYIN Vowels Topic 1 of 2 Continue | Passed |
| TC-02 | Continue restores a writing draft | 1. Select the Home continue card.<br>2. Inspect the restored canvas. | The correct writing topic opens with the original draft geometry. | Continue reopened the Vowels writing topic. The restored stroke path exactly matched the original draft. | Passed |
| TC-03 | Reload retains the draft | 1. Reload the active writing topic.<br>2. Compare stroke geometry. | Reload restores the same unsubmitted stroke. | After a full route reload, the restored stroke path exactly matched the original draft. | Passed |
| TC-04 | Language change retains a draft | 1. Change language to Tagalog in Settings.<br>2. Return Home and continue the topic. | Localized writing practice retains the existing stroke. | After switching to Tagalog and continuing the topic, the restored stroke path exactly matched the original draft. | Passed |
| TC-05 | Offline reload of a writing draft | 1. Load a writing draft online.<br>2. Disable network and reload the topic.<br>3. Inspect the restored canvas. | The cached topic reloads offline with its saved draft. | The offline reload could not render the writing canvas. The failed service-worker installation prevented reliable offline preparation. | Blocked |

Table 31 presents five cases: 4 passed, 0 failed and 1 were blocked. The active topic and draft geometry persisted across Home continuation, reload and language switching. The offline reload case remained blocked by the cache-installation defect.

## Defect and retest history

 BAYA-DEF-01: homepage SRI mismatch aborts service-worker installation; 18 font URLs also returned the HTML shell. Repair deployed asset delivery and regenerate the manifest against final served bytes, then retest offline installation and all dependent cases. No application fix or deployment was made.


The initial DOM serialization issue and cumulative text-scaling failure were harness errors. Their original records remain under harness-initial and observations.json. The corrected responsive measurements are in responsive-retest.json. No real application failure was overwritten by a passing application retest.

## Reproduction

From C:\BAYA run `node scripts/testing/baya-live-functional.mjs`, then the live LiteRT, resume, retest, service-worker diagnostic, integrity and content-check scripts in the same directory. They use the exact live URL and isolated Chrome profiles. The main harness records raw outcomes; the report builder applies documented evidence adjudication. The installed Chrome executable and Node with WebSocket support are required. Avoid interpreting the LiteRT script’s HTTP-cache reload as successful PWA installation.


Additional visual defect: **BAYA-DEF-02 (Low)** — Page 3 activity icons rendered as empty square glyphs while the character images loaded. See [defect details](defects/BAYA-DEF-02.md) for reproduction, evidence and the proposed font-delivery correction.


# Local correction and retest update — 18 November 2026

Update of 18 November 2026: both reported defects passed local retesting after corrections. Fifteen cases were rerun across offline operation, visual assets and lesson resume; all 15 passed. Tables 18–31 retain the original live results. Tables 32–34 record the local retests separately. Production deployment and live verification remain pending; the authenticated mentor case remains blocked.

The service worker now accepts hosting-added HTML comments while verifying the expected entry-script references. Exact checksums remain enforced for scripts, model files, runtime files and other static assets. Exported fonts use root-relative /assets/fonts/ URLs. Missing static asset routes return 404 rather than the application HTML shell.

Local production export at http://127.0.0.1:5055; Windows; isolated Chrome 157; 1280 × 800; HTTP cache disabled for offline checks; hosting-added HTML comment simulated. Not the live Netlify deployment.

Validation: 58 tests in 8 targeted suites passed; TypeScript, lint and the clean web export passed. Asset audit: 185/185 checksum matches and missing-font request returned 404.

## Table 32 — Offline Storybook and PWA Local Retest Results

| Test Case ID | Description | Steps | Expected Results | Actual Results | Status |
|---|---|---|---|---|---|
| TC-01 | Online cache preparation | 1. Visit all storybook pages online.<br>2. Wait for the service worker and inspect cache entries. | The service worker controls the page and caches local app assets. | The corrected service worker activated and cached the export despite the injected hosting comment. All 185 checksummed assets matched. | Passed |
| TC-02 | Offline replay opening | 1. Disable network in the isolated browser.<br>2. Reload learner Settings and open replay. | Cached replay opens offline. | With HTTP cache disabled and network emulation offline, Settings reloaded and opened storybook Page 1. | Passed |
| TC-03 | Offline five-page navigation | 1. While offline, advance through all five pages. | Every page remains navigable with loaded local images. | All five pages advanced in order offline, with every recorded local image loaded. | Passed |
| TC-04 | Offline language and Settings | 1. Close replay while offline.<br>2. Select Tagalog in Settings and reopen replay. | Offline Settings and localized storybook content remain available. | Offline Settings accepted Tagalog; replay opened Kilalanin ang BAYA! without a network connection. | Passed |
| TC-05 | Offline reload retains acknowledgement | 1. Close replay and reload welcome while offline. | Welcome reloads without repeating the acknowledged introduction. | The welcome screen reloaded offline in Tagalog without reopening the acknowledged introduction. | Passed |

All five local retests passed. Installation tolerated the simulated hosting comment and offline replay, language selection and state retention worked with the normal HTTP cache disabled. These results validate the corrected local export, not an installed native PWA or the current Netlify deployment.

## Table 33 — Storybook Visual Assets Local Retest Results

| Test Case ID | Description | Steps | Expected Results | Actual Results | Status |
|---|---|---|---|---|---|
| TC-01 | Page 1 visual assets | 1. View storybook Page 1.<br>2. Inspect rendered imagery, labels and available source links. | The intended local imagery loads with meaningful labels; source links appear where specified. | The intact Bayani mascot loaded on Page 1 in the cached offline storybook. | Passed |
| TC-02 | Page 2 visual assets | 1. View storybook Page 2.<br>2. Inspect rendered imagery, labels and available source links. | The intended local imagery loads with meaningful labels; source links appear where specified. | The real-eagle collage and source caption loaded on Page 2 while offline. | Passed |
| TC-03 | Page 3 visual assets | 1. View storybook Page 3.<br>2. Inspect rendered imagery, labels and available source links. | The intended local imagery loads with meaningful labels; source links appear where specified. | The search, sound, pencil and leaf icons rendered correctly. Ionicons loaded from the root-relative font URL; the four character images also loaded. | Passed |
| TC-04 | Page 4 visual assets | 1. View storybook Page 4.<br>2. Inspect rendered imagery, labels and available source links. | The intended local imagery loads with meaningful labels; source links appear where specified. | Ba, Be/Bi and Bo/Bu guide images loaded on Page 4 while offline. | Passed |
| TC-05 | Page 5 visual assets | 1. View storybook Page 5.<br>2. Inspect rendered imagery, labels and available source links. | The intended local imagery loads with meaningful labels; source links appear where specified. | Both organization artworks and the Mini Gavino portrait loaded on Page 5 while offline. | Passed |

All five local visual-asset retests passed. Page 3 no longer displayed empty-square icons, and the font loaded from its root-relative URL. The other four pages retained their imagery offline. This closes BAYA-DEF-02 locally; production confirmation remains pending.

## Table 34 — Lesson Resume and Draft Persistence Local Retest Results

| Test Case ID | Description | Steps | Expected Results | Actual Results | Status |
|---|---|---|---|---|---|
| TC-01 | Home identifies the active topic | 1. Start Vowels writing practice.<br>2. Draw one stroke without submitting.<br>3. Open learner Home. | The continue card identifies the active Vowels topic. | Home identified the active Vowels topic and offered Continue. | Passed |
| TC-02 | Continue restores a writing draft | 1. Select the Home continue card.<br>2. Inspect the restored canvas. | The correct writing topic opens with the original draft geometry. | Continue restored the Vowels writing topic with a stroke path identical to the original draft. | Passed |
| TC-03 | Reload retains the draft | 1. Reload the active writing topic.<br>2. Compare stroke geometry. | Reload restores the same unsubmitted stroke. | The original stroke path survived a full reload of the writing topic. | Passed |
| TC-04 | Language change retains a draft | 1. Change language to Tagalog in Settings.<br>2. Return Home and continue the topic. | Localized writing practice retains the existing stroke. | Switching to Tagalog and continuing the topic retained the original draft geometry. | Passed |
| TC-05 | Offline reload of a writing draft | 1. Load a writing draft online.<br>2. Disable network and reload the topic.<br>3. Inspect the restored canvas. | The cached topic reloads offline with its saved draft. | After successful cache installation, an offline reload restored the writing draft exactly, with the HTTP cache disabled. | Passed |

All five local resume retests passed. The draft geometry survived continuation, reload, language switching and an offline reload after successful service-worker installation. The original offline blocker is resolved in this local environment.

