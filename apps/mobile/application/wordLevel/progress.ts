import { createApprovedModules } from '../../content/modules/catalog';
import { order, type Topic } from '../../content/wordLevel';
import { appState } from '../../data/database/repositories/appStateRepository';
import type { DatabaseConnection } from '../../data/database/types';
import { getReadyDatabase } from '../services/localDatabase';
import { applyCompletedTopics, localLearnerService } from '../services/localLearnerService';
import { canPractice, developmentPreview } from '../wordRecognition/gates';
import { advance, initial, unlocked, validRun, type Action, type Run } from './session';

export type Pilot = { owner: string; runs: Run[]; preview: boolean };
const key = (owner: string, preview: boolean) =>
  'word-level:pilot-v1:' + (preview ? 'preview:' : 'learner:') + owner;

async function load(db: DatabaseConnection): Promise<Pilot | null> {
  const learner = await localLearnerService.getActiveLearner(db);
  if (!learner) return null;
  const owner = learner.profile_id;
  const completed = await localLearnerService.getCompletedTopicIds(db);
  const modules = applyCompletedTopics(createApprovedModules(), completed);
  if (!canPractice(modules)) return null;
  const preview = developmentPreview && modules.some((m) => m.status !== 'completed');
  const raw = await appState.read(db, key(owner, preview));
  const runs: Run[] = raw === undefined ? order.map(initial) : JSON.parse(raw);
  if (
    !Array.isArray(runs) ||
    runs.length !== order.length ||
    !order.every((topic, i) => validRun(runs[i], topic) && (!runs[i].revision || unlocked(runs, topic)))
  )
    throw Error('Cannot restore this practice record');
  return { owner, preview, runs };
}

export async function openPilot(connection?: DatabaseConnection) {
  const db = connection ?? (await getReadyDatabase());
  if (!db.withTransactionAsync) throw Error('Practice requires local storage');
  return db.withTransactionAsync(load);
}

export async function submitPilot(
  pilot: Pilot,
  topic: Topic,
  action: Action,
  connection?: DatabaseConnection
) {
  const db = connection ?? (await getReadyDatabase());
  if (!db.withTransactionAsync) throw Error('Practice requires local storage');
  return db.withTransactionAsync(async (tx) => {
    const state = await load(tx);
    if (
      !state ||
      state.owner !== pilot.owner ||
      state.preview !== pilot.preview ||
      !unlocked(state.runs, topic)
    )
      throw Error('Practice access changed');
    const i = order.indexOf(topic);
    const run = state.runs[i];
    if (run.revision !== pilot.runs[i]?.revision) throw Error('Practice has moved on');
    state.runs[i] = advance(run, action);
    const stateKey = key(state.owner, state.preview);
    if (action.type === 'repeat') {
      await appState.save(tx, stateKey + ':' + topic + ':round:' + run.round, JSON.stringify(run));
    }
    await appState.save(tx, stateKey, JSON.stringify(state.runs));
    return state;
  });
}
