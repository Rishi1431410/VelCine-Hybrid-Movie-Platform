import { ISQLiteDriver } from './android-sqlite';

/**
 * Pure TypeScript In-Memory SQLite Driver
 * Supports table storage, conflict resolution, indexing, and parameterized queries
 * for Vitest headless environments and unit testing without native Android libraries.
 */
export class InMemorySQLiteDriver implements ISQLiteDriver {
  private tables = new Map<string, Map<string, Record<string, unknown>>>();

  async execute(sql: string): Promise<void> {
    const statements = sql
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0);

    for (const stmt of statements) {
      if (stmt.toUpperCase().startsWith('CREATE TABLE')) {
        const match = stmt.match(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(\w+)/i);
        if (match && !this.tables.has(match[1])) {
          this.tables.set(match[1], new Map());
        }
      } else if (stmt.toUpperCase().startsWith('DELETE FROM') && !stmt.toUpperCase().includes('WHERE')) {
        const match = stmt.match(/DELETE\s+FROM\s+(\w+)/i);
        if (match && this.tables.has(match[1])) {
          this.tables.get(match[1])!.clear();
        }
      }
    }
  }

  async run(sql: string, values: unknown[] = []): Promise<{ changes?: number }> {
    const trimmed = sql.trim();

    if (trimmed.toUpperCase().startsWith('INSERT INTO')) {
      const match = trimmed.match(/INSERT\s+INTO\s+(\w+)\s*\(([\s\S]+?)\)\s*VALUES\s*\(([\s\S]+?)\)/i);
      if (!match) return { changes: 0 };

      const tableName = match[1];
      const columns = match[2].split(',').map(c => c.trim());
      const hasOnConflict = trimmed.toUpperCase().includes('ON CONFLICT');

      if (!this.tables.has(tableName)) {
        this.tables.set(tableName, new Map());
      }
      const table = this.tables.get(tableName)!;

      const record: Record<string, unknown> = {};
      columns.forEach((col, idx) => {
        record[col] = values[idx];
      });

      let key = String(record.id);
      if (tableName === 'user_interactions') {
        key = `${record.user_id}::${record.catalog_item_id}`;
      } else if (tableName === 'watch_progress') {
        key = `${record.user_id}::${record.catalog_item_id}::${record.season_num}::${record.episode_num}`;
      } else if (tableName === 'catalog_items') {
        key = String(record.external_id || record.id);
      }

      if (table.has(key) && !hasOnConflict) {
        throw new Error(`Unique constraint violation in table ${tableName}: key ${key}`);
      }

      table.set(key, record);
      return { changes: 1 };
    }

    if (trimmed.toUpperCase().startsWith('UPDATE')) {
      const match = trimmed.match(/UPDATE\s+(\w+)\s+SET\s+([\s\S]+?)\s+WHERE\s+([\s\S]+)/i);
      if (!match) return { changes: 0 };

      const tableName = match[1];
      const table = this.tables.get(tableName);
      if (!table) return { changes: 0 };

      const idVal = String(values[values.length - 1]);
      let updatedCount = 0;

      for (const [key, row] of table.entries()) {
        if (row.id === idVal || key === idVal) {
          if (tableName === '_sync_outbox') {
            if (trimmed.includes('status = ?') && trimmed.includes('error_message = ?') && trimmed.includes('retry_count = ?')) {
              row.retry_count = values[0];
              row.status = values[1];
              row.error_message = values[2];
            } else if (trimmed.includes('status = ?') && trimmed.includes('error_message = ?')) {
              row.status = values[0];
              row.error_message = values[1];
            }
          }
          updatedCount++;
        }
      }
      return { changes: updatedCount };
    }

    if (trimmed.toUpperCase().startsWith('DELETE FROM')) {
      const matchWhere = trimmed.match(/DELETE\s+FROM\s+(\w+)\s+WHERE\s+id\s*=\s*\?/i);
      if (matchWhere) {
        const tableName = matchWhere[1];
        const table = this.tables.get(tableName);
        if (!table) return { changes: 0 };

        const idVal = String(values[0]);
        let deleted = 0;
        for (const [key, row] of table.entries()) {
          if (row.id === idVal) {
            table.delete(key);
            deleted++;
          }
        }
        return { changes: deleted };
      }

      const matchAll = trimmed.match(/DELETE\s+FROM\s+(\w+)/i);
      if (matchAll && this.tables.has(matchAll[1])) {
        const cnt = this.tables.get(matchAll[1])!.size;
        this.tables.get(matchAll[1])!.clear();
        return { changes: cnt };
      }

      return { changes: 0 };
    }

    return { changes: 0 };
  }

  async query<T = unknown>(sql: string, values: unknown[] = []): Promise<T[]> {
    const trimmed = sql.trim();
    const match = trimmed.match(/SELECT\s+([\s\S]+?)\s+FROM\s+(\w+)(?:\s+WHERE\s+([\s\S]+?))?(?:\s+ORDER\s+BY\s+([\s\S]+?))?(?:\s+LIMIT\s+(\d+|\?))?$/i);
    if (!match) return [];

    const tableName = match[2];
    const whereClause = match[3];
    const orderByClause = match[4];
    const limitClause = match[5];

    const table = this.tables.get(tableName);
    if (!table) return [];

    let rows = Array.from(table.values());

    if (whereClause) {
      if (tableName === 'watch_progress' && whereClause.includes('user_id = ? AND catalog_item_id = ? AND season_num = ? AND episode_num = ?')) {
        rows = rows.filter(
          r => r.user_id === values[0] &&
               r.catalog_item_id === values[1] &&
               Number(r.season_num) === Number(values[2]) &&
               Number(r.episode_num) === Number(values[3])
        );
      } else if (tableName === 'watch_progress' && whereClause.includes('user_id = ?')) {
        rows = rows.filter(r => r.user_id === values[0]);
      } else if (tableName === 'user_interactions' && whereClause.includes('user_id = ? AND catalog_item_id = ?')) {
        rows = rows.filter(r => r.user_id === values[0] && r.catalog_item_id === values[1]);
      } else if (tableName === 'user_interactions' && whereClause.includes('user_id = ? AND in_watchlist = 1')) {
        rows = rows.filter(r => r.user_id === values[0] && Boolean(r.in_watchlist) && !r.deleted_at);
      } else if (tableName === 'user_interactions' && whereClause.includes('user_id = ?')) {
        rows = rows.filter(r => r.user_id === values[0]);
      } else if (tableName === 'catalog_items' && whereClause.includes('external_id = ?')) {
        rows = rows.filter(r => r.external_id === values[0]);
      } else if (tableName === 'catalog_items' && /\bid\s*=\s*\?/.test(whereClause)) {
        rows = rows.filter(r => r.id === values[0]);
      } else if (tableName === 'catalog_items') {
        rows = rows.filter(r => !r.deleted_at);
        if (whereClause.includes('media_type = ?')) {
          rows = rows.filter(r => r.media_type === values[0]);
        }
      } else if (tableName === 'offline_downloads_meta' && /\buser_id\s*=\s*\?/.test(whereClause)) {
        rows = rows.filter(r => r.user_id === values[0]);
      } else if (tableName === 'offline_downloads_meta' && /\bid\s*=\s*\?/.test(whereClause)) {
        rows = rows.filter(r => r.id === values[0]);
      } else if (tableName === '_sync_outbox') {
        if (whereClause.includes("status IN ('pending', 'failed')")) {
          rows = rows.filter(r => r.status === 'pending' || r.status === 'failed');
        } else if (whereClause.includes("status = 'dead_letter'")) {
          rows = rows.filter(r => r.status === 'dead_letter');
        } else if (/\bid\s*=\s*\?/.test(whereClause)) {
          rows = rows.filter(r => r.id === values[0]);
        }
      }
    }

    if (orderByClause && orderByClause.includes('client_updated_at ASC')) {
      rows.sort(
        (a, b) => new Date(String(a.client_updated_at)).getTime() - new Date(String(b.client_updated_at)).getTime()
      );
    }

    let limit = 1000;
    if (limitClause) {
      if (limitClause === '?') {
        limit = Number(values[values.length - 1]);
      } else {
        limit = parseInt(limitClause, 10);
      }
    }

    return rows.slice(0, limit) as T[];
  }

  async close(): Promise<void> {
    this.tables.clear();
  }
}
