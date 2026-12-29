import { approvedCurriculum } from '../../content/approvedCurriculum';

// The existing workspace upload contract covers nine topic IDs. New local
// exercises stay in SQLite until the receiving schema supports them.
const supported = new Set([
  'topic-1-1', 'topic-1-2', 'topic-1-3', 'topic-1-4', 'topic-1-5',
  'topic-2-1', 'topic-2-2', 'topic-3-1', 'topic-3-2',
]);

export const workspaceCurriculum = approvedCurriculum
  .map(module => ({ ...module, topics: module.topics.filter(topic => supported.has(topic.id)) }))
  .filter(module => module.topics.length > 0);
