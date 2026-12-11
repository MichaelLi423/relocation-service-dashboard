import { describe, expect, it } from 'vitest';
import { bootstrapDatabase, MIGRATIONS } from '../../src/domain/capabilities/local-data-persistence/bootstrap';
import { closeDatabase, openDatabase, readSchemaVersion } from '../../src/domain/capabilities/local-data-persistence/connection';
import { runMigrations } from '../../src/domain/capabilities/local-data-persistence/migration';
import { LATEST_SCHEMA_VERSION } from '../../src/domain/capabilities/local-data-persistence/schema-v24';
import { projectSnapshotHash } from '../../src/domain/capabilities/local-data-persistence/target-snapshot';
import { SqliteProjectRepository } from '../../src/domain/capabilities/local-data-persistence/repositories';
import { createPendingProject } from '../../src/domain/capabilities/relocation-project-lifecycle/project';
import { cleanupTempDir, makeTempDir } from '../helpers/tmp-db';

describe('schema v23：项目物流公司', () => {
  it('v22 旧项目新增 null，原有数据、触发器和导入哈希保留；重启及读回兼容', () => {
    const dir = makeTempDir();
    let db = openDatabase({ path: `${dir}/workbench.db` });
    try {
      runMigrations(db, { migrations: MIGRATIONS.filter((m) => m.version <= 22), backupDir: `${dir}/backups` });
      db.prepare(`INSERT INTO projects (id,temp_no,status,project_note,created_at,updated_at)
        VALUES ('old','TP-OLD','executing','旧备注','2026-08-01','2026-08-02')`).run();
      const before = db.prepare("SELECT * FROM projects WHERE id='old'").get();
      const triggers = db.prepare("SELECT name,sql FROM sqlite_master WHERE type='trigger' AND tbl_name='projects'").all();
      const hash = projectSnapshotHash(db, 'old');
      closeDatabase(db);
      const boot = bootstrapDatabase({ dataDir: dir });
      db = boot.db;
      expect(boot.migrationResult.applied.map(m => m.version)).toContain(23);
      expect(readSchemaVersion(db)).toBe(LATEST_SCHEMA_VERSION);
      expect(db.prepare("SELECT * FROM projects WHERE id='old'").get()).toEqual({ ...before, logistics_company: null });
      expect(projectSnapshotHash(db, 'old')).toBe(hash);
      expect(db.prepare("SELECT name,sql FROM sqlite_master WHERE type='trigger' AND tbl_name='projects'").all()).toEqual(triggers);
      expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
      const repo = new SqliteProjectRepository(db);
      expect(repo.findById('old')!.logisticsCompany).toBeNull();
      const project = createPendingProject({ logisticsCompany: '  新物流  ' });
      repo.save(project);
      expect(repo.findById(project.id)!.logisticsCompany).toBe('新物流');
      closeDatabase(db);
      db = bootstrapDatabase({ dataDir: dir }).db;
      expect(new SqliteProjectRepository(db).findById(project.id)!.logisticsCompany).toBe('新物流');
    } finally {
      closeDatabase(db);
      cleanupTempDir(dir);
    }
  });
});
