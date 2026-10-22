import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

export type Database = NodePgDatabase;
export type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

export interface TenantContext {
  tenantId: string;
  userId?: string;
}

export interface DbClient {
  /** For global tables only. City tables always go through withTenant. */
  db: Database;
  withTenant: <T>(ctx: TenantContext, fn: (tx: Tx) => Promise<T>) => Promise<T>;
  /**
   * A transaction with only app.user_id set and no city, for reads that span the user's
   * cities, such as user_tenants() at sign-in (D-015). City tables stay closed otherwise.
   */
  withUser: <T>(userId: string, fn: (tx: Tx) => Promise<T>) => Promise<T>;
  /** Resolves when the database answers a trivial query. */
  ping: () => Promise<void>;
  close: () => Promise<void>;
}

export interface DbClientOptions {
  max?: number;
  /** Server-side limit per statement; a slower query is cancelled (docs/08-escalabilidad.md). */
  statementTimeoutMs?: number;
}

export function createDbClient(connectionString: string, options: DbClientOptions = {}): DbClient {
  const pool = new Pool({
    connectionString,
    max: options.max,
    statement_timeout: options.statementTimeoutMs,
  });
  const db = drizzle(pool);

  // is_local = true scopes both settings to this transaction, so a pooled connection
  // never carries one city or user into the next request.
  async function withTenant<T>(ctx: TenantContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.tenant_id', ${ctx.tenantId}, true)`);
      await tx.execute(sql`select set_config('app.user_id', ${ctx.userId ?? ''}, true)`);
      return fn(tx);
    });
  }

  async function withUser<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.tenant_id', '', true)`);
      await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
      return fn(tx);
    });
  }

  async function ping(): Promise<void> {
    await db.execute(sql`select 1`);
  }

  return { db, withTenant, withUser, ping, close: () => pool.end() };
}
