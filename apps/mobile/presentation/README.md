# Presentation

[Back to the app](../README.md) · [Routes](../../../docs/architecture/routes.md)

Screens and controls render state and collect input. Put view logic in [components](components/), shared hooks in [hooks](hooks/) and text in [localization](localization/). Expo discovers pages in [app](../app/).

The [writing screen](components/learner/writing/WritingPracticeScreen.tsx) captures strokes. [Writing assessment](../application/characterActivities/writingAssessment.ts) decides how to interpret the result. UI code calls services and keeps SQL, SDK calls and storage out of the view.
