/**
 * apps/mobile/data/database/index.ts
 *
 * Primary entry point for the BAYA SQLite database foundation.
 * Exposes SQLite connections, migrations and repositories. Application startup lives in localDatabase.ts.
 */

export * from './types';
export * from './connection';
export * from './migrate';
export * from './seed';
export * from './migrations';
export * from './repositories/lessonRepository';
export * from './repositories/profileRepository';
export * from './repositories/progressRepository';
export * from './repositories/workspaceRepository';
export * from './repositories/syncRepository';
