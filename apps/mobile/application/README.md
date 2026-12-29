# Application

[Back to the app](../README.md) · [Six examples](../../../docs/architecture/three-tier.md#six-flows-to-demonstrate)

[Services](services/) coordinate learner actions. [Character activities](characterActivities/), [word recognition](wordRecognition/), [rewards](rewards/) and [achievements](achievements/) own their decisions. Reuse the existing [curriculum](../content/) and [ML pipeline](../ml/).

[Local database startup](services/localDatabase.ts) opens the store and supplies migration callbacks. [Cloud workflows](cloud/) and [progress](progress/) can synchronize after a local save. A lesson can finish without a remote response.
