// Set to true and reload a development build to browse Character Level topics.
// Preview lessons do not save drafts, writing attempts, completion or rewards.
// Checkpoint quizzes and the separate web word pilot keep their own access rules.
export const lessonPolicy = {
  previewAllTopics: false,
  // null uses the selected model's raw probability floor. Try 0.75 only in preview.
  previewOcrFloor: null as number | null,
};
if (lessonPolicy.previewOcrFloor !== null && !(lessonPolicy.previewOcrFloor > 0 && lessonPolicy.previewOcrFloor <= 1)) {
  throw Error('Set previewOcrFloor to null or a fraction above 0 and at most 1.');
}
export const previewLessons = typeof __DEV__ !== 'undefined' && __DEV__ && lessonPolicy.previewAllTopics;
