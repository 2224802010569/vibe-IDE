import type { StorageMigration } from '../types';
import { migration001Init } from './001_init';

export const STORAGE_MIGRATIONS: readonly StorageMigration[] = [
  migration001Init,
];
