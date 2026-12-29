import { kudlitIntro, pangkaltasIntro } from './modifierLessons';
import { characterForms } from './characterForms';

export const curriculumLevels = [
  { id: 'characters', en: 'Characters', tl: 'Mga simbolo', status: 'active' },
  { id: 'syllables', en: 'Syllables', tl: 'Pantig', status: 'pilot' },
  { id: 'words', en: 'Words', tl: 'Salita', status: 'preview' },
] as const;

// All currently scored modules belong to Character Level.
export interface ApprovedModule {
  readonly id: string;
  readonly title: string;
  readonly topics: readonly { readonly id: string; readonly title: string }[];
}

export const APPROVED_CONTENT_VERSION_ID = "version-baya-modules-1-to-3-v1";

export const approvedCurriculum: readonly ApprovedModule[] = Object.freeze([
  Object.freeze({
    id: "module-1",
    title: "Pagkilala sa Baybayin",
    topics: Object.freeze([
      Object.freeze({
        id: "topic-1-1",
        title: "Kasaysayan at Kahalagahan ng Baybayin",
      }),
      Object.freeze({ id: "topic-1-2", title: "Baybayin: Isang Silabaryo (Pantigan)" }),
      Object.freeze({
        id: "topic-1-3",
        title: "Ang 17 Simbolo ng Baybayin",
      }),
      Object.freeze({ id: "topic-1-4", title: "Magkaibang Letra, Iisang Simbolo?" }),
      Object.freeze({ id: "topic-1-5", title: "Paano naman ang Da at Ra?" }),
    ]),
  }),
  Object.freeze({
    id: "module-2",
    title: "Baybayin Characters",
    topics: Object.freeze([
      Object.freeze({ id: "topic-2-1", title: "Ang mga Patinig" }),
      Object.freeze({ id: "topic-2-2", title: "Kilalanin ang mga Katinig" }),
    ]),
  }),
  Object.freeze({
    id: "module-kudlit",
    title: "Kudlit",
    topics: Object.freeze([
      Object.freeze(kudlitIntro),
      ...characterForms.flatMap(form => {
        const topic = Object.freeze({ id: form.topicId, title: form.title });
        return form.position === 'virama' ? [Object.freeze(pangkaltasIntro), topic] : [topic];
      }),
    ]),
  }),
  Object.freeze({
    id: "module-3",
    title: "Assessment",
    topics: Object.freeze([
      Object.freeze({ id: "topic-3-1", title: "Mga Patinig" }),
      Object.freeze({ id: "topic-3-2", title: "Mga Katinig" }),
      ...characterForms.map(form => Object.freeze({ id: form.writingId, title: form.writingTitle })),
    ]),
  }),
]);
