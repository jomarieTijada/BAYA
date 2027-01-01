import { previewLessons } from '../../constants/lessonPolicy';
/** All learner content is bounded by the approved manifest, including fallbacks. */
import { activityContentService, activityContentFromDatabase } from './activityContentService';
import { modifierLesson } from '../../content/modifierLessons';
import { getBaybayinCharacterTopic } from '../../content/baybayinCharactersData';
import { getWritingTopic } from '../../content/writingLessonData';
import { lessonRepository } from '../../data/database/repositories/lessonRepository';
import type { DatabaseConnection } from '../../data/database/types';
import { createApprovedModules, type Module, type Topic } from '../../content/modules/catalog';
import { getReadyDatabase } from './localDatabase';
import { applyCompletedTopics, localLearnerService } from './localLearnerService';

export function normalizeLessonId(id: string | number): string {
  const value = String(id).trim();
  if (/^\d+$/.test(value)) {
    return `module-${Number(value)}`;
  } else {
    return value;
  }
}

export const curriculumService = {
  async getCurriculumModules(dbOverride?: DatabaseConnection): Promise<Module[]> {
    const modules = createApprovedModules();
    try {
      const db = dbOverride ?? await getReadyDatabase();
      const lessons = await lessonRepository.getLessons(undefined, db);
      for (const module of modules) {
        const row = lessons.find((lesson) => lesson.lesson_id === module.id);
        if (row) {
          module.title = row.title;
          const activities = await lessonRepository.getActivitiesByLesson(module.id, db);
          for (const topic of module.topics) {
            const activity = activities.find((item) => item.activity_id === topic.id);
            if (activity) topic.title = activity.title;
          }
        }
      }
      applyCompletedTopics(modules, await localLearnerService.getCompletedTopicIds(db));
    } catch {
    }
    let content;
    if (dbOverride) {
      content = activityContentFromDatabase(dbOverride);
    } else {
      content = activityContentService;
    }
    await Promise.all(modules.flatMap(module => module.topics.map(async topic => {
      topic.contentAvailable = !!modifierLesson(topic.id) || getBaybayinCharacterTopic(topic.id) !== null || getWritingTopic(topic.id) !== null || !!(await content.getByTopicId(topic.id));
    })));
    // Only change the view. Completion, checkpoint eligibility and backup use real evidence.
    if (previewLessons) {
      for (const module of modules) {
        if (module.status === 'locked') module.status = 'current';
        for (const topic of module.topics) {
          if (topic.status === 'locked' && topic.contentAvailable) topic.status = 'available';
        }
      }
    }
    return modules;
  },

  async getModuleById(lessonId: string | number, dbOverride?: DatabaseConnection): Promise<Module | null> {
    const id = normalizeLessonId(lessonId);
    const modules = await this.getCurriculumModules(dbOverride);
    return modules.find((module) => module.id === id) ?? null;
  },

  async getModuleTopics(lessonId: string | number, dbOverride?: DatabaseConnection): Promise<Topic[]> {
    return (await this.getModuleById(lessonId, dbOverride))?.topics ?? [];
  },

  async getTopicById(topicId: string, dbOverride?: DatabaseConnection): Promise<Topic | null> {
    const modules = await this.getCurriculumModules(dbOverride);
    return modules.flatMap((module) => module.topics).find((topic) => topic.id === topicId) ?? null;
  },
};
