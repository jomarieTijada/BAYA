# BAYA content architecture

## Ownership and current content

`approvedCurriculum.ts` defines 17 Character Level topics in four modules. The five introductory stories lead to vowels and base consonants, then Introduction to Kudlit, Upper Kudlit, Lower Kudlit, Introduction to Pangkaltas and Krus-Kudlit (X). Writing practice covers all five groups in the same order. Pantig is reserved for syllable formation and recognition. Salita retains the unscored web word preview.

`characterForms.ts` pairs the three modified topics with their writing topics. `baybayinCharactersData.ts` resolves each family from the selected model's base and modifier metadata. The two three-page introductions live in `modifierLessons.ts`. Legacy completions of Upper Kudlit and Krus-Kudlit credit their formerly embedded introductions without writing attempts or issuing rewards. The 42 exploration examples in `modifierExamples.ts` are separate from the word bank and await teacher review where newly authored. The 17 foundation examples remain the source of the word preview. The 100 source questions keep their original IDs, order and checkpoint membership. Additional prompts come directly from character labels and approved artwork, with 14 virama matches and 42 independent writing prompts. They are separate from the source document.

The optional Picture pairs activity opens from the vowel and basic consonant lessons. `characterActivities/picturePairs.ts` adds practice sentences and uses Araw for the sun picture. The original Aso example stays in the writing dictionary. Picture rounds reuse character recordings and do not submit answers or advance lesson progress.

`exampleArtwork.ts` maps word and picture-pair identifiers to bundled illustrations for offline use. See [illustration sources and licenses](../assets/illustrations/examples/CREDITS.md).

`modules/catalog.ts` derives view models from that manifest. The database seed and curriculum service use the same IDs. Historical rows are retained. `application/services/localLearnerService.ts` applies completion and unlocks the next topic. When adding a topic, also check its screen in `app/learner/activities/[topicId].tsx`, assessment placement, reward rules and Supabase progress migrations.

`topics/` preserves pre-existing teaching previews. Their original comments do not prove validator approval. The learner route uses `application/services/activityContentService.ts`. The built-in `approvedStorybook.ts` source contains the five supplied story pages, takes precedence over stored previews, and works offline.

## Runtime pipeline

Approved manifest → SQLite repositories → services → validated view models → shared screens/cards/story/media.

`activity_content` (migration 003) stores JSON payloads with validation status, source provenance, revision, and review timestamp. The seed reconciles approved curriculum rows and the five supplied story payloads. That source label records the supplied provenance; it is not an authenticated validator identity. Those supplied pages are bundled as the offline source of truth. Future topics require explicitly approved data. Unknown IDs, unavailable databases, malformed JSON, missing review metadata, drafts and unsupported activity types return an unavailable state.

The review metadata is a delivery gate, not an authentication mechanism. A future backend must authorize publication and verify its source before storing records. `ActivityContentSource` is the adapter boundary for an authenticated CMS; it returns the same records as SQLite and is passed to `createActivityContentService`. No network fetching or HTML rendering belongs in screens.

## Activity payload

Example shape (illustrative only; this is not approved curriculum):

```json
{
  "id": "topic-7-20",
  "moduleId": "module-7",
  "moduleTitle": "Validator-supplied module title",
  "title": "Validator-supplied topic title",
  "steps": [
    {
      "id": "topic-7-20-story-1",
      "type": "story",
      "title": "Validator-supplied heading",
      "content": {
        "title": "Validator-supplied heading",
        "content": "Validator-approved paragraph.",
        "storyMessage": "Validator-approved mascot message.",
        "illustration": {
          "type": "asset",
          "assetId": "reviewed-illustration-id"
        }
      }
    }
  ]
}
```

The parser bounds text length, number of steps and unique step IDs. It accepts `story`, legacy `slide`/`concept`, `video` and `audio`. Character Level assessments now have a typed, bundled source in `characterActivities/` and a dedicated `/learner/character-activities` route. The generic quiz renderer dispatches to that working hub. Unspecified legacy practice/writing steps remain unavailable; the existing foundational WritingPracticeScreen continues to use its own approved curriculum and mastery contract. Character assessments do not mark a generic lesson step complete.

Persist additional reviewed JSON using parameterized SQL into `activity_content` only after approval, with `validation_status = 'approved'`, a positive `revision`, a valid source/reviewer identifier and an ISO `reviewed_at`. `activity_id` must reference an approved seeded activity. The service derives module/topic display titles and position from the manifest. Do not mark preview content approved merely to make it visible.

## Media

Content references `{ "type": "asset", "assetId": "..." }` or `{ "type": "remote", "source": "https://..." }`. Add reviewed bundled files to `assets/` and a static entry in `mediaCatalog.ts`; the renderer does not change. Missing IDs gracefully fall back. Serialized content cannot supply a local file path, arbitrary numeric module ID, dynamic import, HTML or JavaScript.

Add an actual BAYA-controlled HTTPS origin to `mediaOrigins.ts` before enabling remote media. The list is intentionally empty until one is configured. Origins match exactly, including port; credentials, HTTP, lookalike hosts and other schemes are rejected. A new validator video or illustration on an approved origin changes only its payload. CDN redirect policy is the hosting provider's responsibility.

`VideoPlayer`, `AudioPlayer`, `ImageViewer` and `MediaFallback` share source resolution. Native playback uses Expo SDK 57 video/audio hooks, web video uses native browser controls. Missing sources, download/decode errors and video load errors show learner-facing fallback text without internal paths. Completion is emitted only by playback completion events; navigating cannot manufacture a completed video.

## Presentation

`presentation/components/ui/cards/` owns card surface, sizes, variants, theme, accessibility and header/content/footer slots. `presentation/components/learner/cards/` composes lesson, topic, activity, story and media cards. Existing lesson/topic screens and the activity renderer use those components. Thin old-path exports are temporary compatibility boundaries, not separate implementations.

`presentation/components/learner/story/StoryPage` is the single presentation template for topics and story activities. It composes StorybookTopicLayout, StoryIllustration, StoryContent and StoryGuide. Videos, approved illustrations and placeholders share the same centered 16:9 visual frame. Titles, paragraphs, optional examples and BAYA messages come from content; topic data cannot select mascot sizes or alternate layouts. Topic identity belongs in the app header. The template uses a two-column spread when both columns fit and stacks when space is narrow. New topics require approved content, not new UI components.

## Validation

Run from `apps/mobile`:

```sh
npx tsc --noEmit
npm run lint
npm test -- --runInBand
npx expo-doctor
npx expo export --platform web
```

Tests cover schema migration, payload approval, malformed content, media policy/fallback, topic state isolation, sequential video completion and responsive navigation. Native device playback still needs a device smoke test before release; test doubles verify event wiring only.
