import type { DatabaseSync } from 'node:sqlite';

/** 仪器联系人和备注：存量仪器两列默认空，不重建表。 */
export const INSTRUMENT_CONTACT_NOTE_MIGRATION_VERSION = 24;
export const LATEST_SCHEMA_VERSION = INSTRUMENT_CONTACT_NOTE_MIGRATION_VERSION;

export function applyInstrumentContactNoteMigration(db: DatabaseSync): void {
  db.exec(`
    ALTER TABLE instruments ADD COLUMN contact TEXT;
    ALTER TABLE instruments ADD COLUMN note TEXT;
  `);
}
