import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { BackupMeta, BackupReason } from './types';

function computeSha256(filePath: string): string {
  const buffer = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function toMetaPath(sqliteBackupPath: string): string {
  return `${sqliteBackupPath}.meta.json`;
}

export function writeBackupSnapshot(params: {
  readonly sourceDbPath: string;
  readonly backupDir: string;
  readonly scopeKey: string;
  readonly reason: BackupReason;
}): BackupMeta {
  if (!fs.existsSync(params.sourceDbPath)) {
    throw new Error(`Source database not found: "${params.sourceDbPath}"`);
  }

  fs.mkdirSync(params.backupDir, { recursive: true });
  const createdAt = Date.now();
  const id = `${createdAt}-${crypto.randomUUID().slice(0, 8)}`;
  const filePath = path.join(params.backupDir, `${id}.sqlite`);
  fs.copyFileSync(params.sourceDbPath, filePath);

  const stat = fs.statSync(filePath);
  const meta: BackupMeta = {
    id,
    scopeKey: params.scopeKey,
    createdAt,
    sizeBytes: stat.size,
    reason: params.reason,
    filePath,
    checksum: computeSha256(filePath),
  };

  fs.writeFileSync(toMetaPath(filePath), JSON.stringify(meta, null, 2), 'utf8');
  console.info(
    `['backup' - 'storage' - 'backup-store.ts']: created snapshot ${id} (${meta.sizeBytes} bytes)`,
  );
  return meta;
}

export function readBackupList(backupDir: string): readonly BackupMeta[] {
  if (!fs.existsSync(backupDir)) {
    return [];
  }

  const files = fs
    .readdirSync(backupDir)
    .filter((name) => name.endsWith('.sqlite.meta.json'));

  const list: BackupMeta[] = [];
  for (const file of files) {
    const raw = fs.readFileSync(path.join(backupDir, file), 'utf8');
    list.push(JSON.parse(raw) as BackupMeta);
  }
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

export function verifyBackupChecksum(meta: BackupMeta): boolean {
  if (!fs.existsSync(meta.filePath)) {
    return false;
  }
  const stat = fs.statSync(meta.filePath);
  if (stat.size <= 0) {
    return false;
  }
  return computeSha256(meta.filePath) === meta.checksum;
}

export function replaceDatabaseFromBackup(params: {
  readonly backupFilePath: string;
  readonly targetDbPath: string;
}): void {
  if (!fs.existsSync(params.backupFilePath)) {
    throw new Error(`Backup file not found: "${params.backupFilePath}"`);
  }
  fs.mkdirSync(path.dirname(params.targetDbPath), { recursive: true });
  removeWalSidecars(params.targetDbPath);
  fs.copyFileSync(params.backupFilePath, params.targetDbPath);
  console.info(
    `['restore' - 'storage' - 'backup-store.ts']: replaced ${params.targetDbPath} from ${params.backupFilePath}`,
  );
}

export function deleteBackupFiles(meta: BackupMeta): void {
  if (fs.existsSync(meta.filePath)) {
    fs.unlinkSync(meta.filePath);
  }
  const metaPath = toMetaPath(meta.filePath);
  if (fs.existsSync(metaPath)) {
    fs.unlinkSync(metaPath);
  }
}

function removeWalSidecars(dbPath: string): void {
  for (const suffix of ['-wal', '-shm']) {
    const sidecar = `${dbPath}${suffix}`;
    if (fs.existsSync(sidecar)) {
      fs.unlinkSync(sidecar);
    }
  }
}
