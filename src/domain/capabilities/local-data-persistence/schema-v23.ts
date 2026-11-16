import type { DatabaseSync } from 'node:sqlite';

/** 项目级物流公司：可空、可后补，不回填批次运输公司。 */
export const PROJECT_LOGISTICS_COMPANY_MIGRATION_VERSION = 23;
export const LATEST_SCHEMA_VERSION = PROJECT_LOGISTICS_COMPANY_MIGRATION_VERSION;

export function applyProjectLogisticsCompanyMigration(db: DatabaseSync): void {
  db.exec('ALTER TABLE projects ADD COLUMN logistics_company TEXT;');
}
