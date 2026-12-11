import { describe, expect, it } from 'vitest';
import { bootstrapDatabase, MIGRATIONS } from '../../src/domain/capabilities/local-data-persistence/bootstrap';
import { closeDatabase, openDatabase, readSchemaVersion } from '../../src/domain/capabilities/local-data-persistence/connection';
import { readBusinessRevision } from '../../src/domain/capabilities/local-data-persistence/identity';
import { runMigrations } from '../../src/domain/capabilities/local-data-persistence/migration';
import { INSTRUMENT_CONTACT_NOTE_MIGRATION_VERSION } from '../../src/domain/capabilities/local-data-persistence/schema-v24';
import { cleanupTempDir, makeTempDir } from '../helpers/tmp-db';

describe('schema v24：仪器联系人和备注', () => {
  it('v23 → v24：旧仪器默认两列为 null，保留旧行、索引、外键和业务修订触发器', () => {
    const dir = makeTempDir();
    const db = openDatabase({ path: `${dir}/workbench.db` });
    const backupDir = `${dir}/migration-backups`;
    try {
      runMigrations(db, { migrations: MIGRATIONS.filter(m => m.version < 24), backupDir });
      expect(readSchemaVersion(db)).toBe(23);
      db.exec(`
        INSERT INTO projects (id, temp_no, status, created_at, updated_at)
        VALUES ('p1', 'TP-V23', 'executing', '2026-08-01', '2026-08-02');
        INSERT INTO instruments (id, project_id, name, serial_no, created_at, updated_at)
        VALUES ('i1', 'p1', '迁移仪器', 'SN-V23', '2026-08-01', '2026-08-02');
      `);
      const row = db.prepare("SELECT * FROM instruments WHERE id = 'i1'").get();
      const schemaObjects = db.prepare(`
        SELECT type, name, sql FROM sqlite_master
        WHERE tbl_name = 'instruments' AND type IN ('index', 'trigger') ORDER BY name
      `);
      const before = schemaObjects.all();
      const foreignKeys = db.prepare('PRAGMA foreign_key_list(instruments)');
      const originalForeignKeys = foreignKeys.all();
      const revision = readBusinessRevision(db);

      const result = runMigrations(db, { migrations: MIGRATIONS, backupDir });
      expect(result.applied.map(m => m.version)).toEqual([INSTRUMENT_CONTACT_NOTE_MIGRATION_VERSION]);
      expect(readSchemaVersion(db)).toBe(24);
      expect(db.prepare("SELECT * FROM instruments WHERE id = 'i1'").get()).toEqual({
        ...row, contact: null, note: null,
      });
      const addedColumns = db.prepare('PRAGMA table_info(instruments)').all()
        .filter(col => col.name === 'contact' || col.name === 'note');
      expect(addedColumns).toMatchObject([
        { name: 'contact', type: 'TEXT', notnull: 0 },
        { name: 'note', type: 'TEXT', notnull: 0 },
      ]);
      expect(schemaObjects.all()).toEqual(before);
      expect(foreignKeys.all()).toEqual(originalForeignKeys);
      expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
      expect(readBusinessRevision(db)).toBe(revision);
      db.prepare("UPDATE instruments SET contact = ?, note = ? WHERE id = 'i1'").run('联系人', '备注');
      expect(readBusinessRevision(db)).toBe(revision + 1);
    } finally {
      closeDatabase(db);
      cleanupTempDir(dir);
    }
  });

  it('全新库引导后再次启动不重复迁移', () => {
    const dir = makeTempDir();
    try {
      const first = bootstrapDatabase({ dataDir: dir });
      closeDatabase(first.db);
      expect(first.migrationResult.toVersion).toBe(24);
      const second = bootstrapDatabase({ dataDir: dir });
      closeDatabase(second.db);
      expect(second.migrationResult.applied).toEqual([]);
    } finally {
      cleanupTempDir(dir);
    }
  });
});
