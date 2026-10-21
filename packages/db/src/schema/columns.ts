import { type SQL, sql } from 'drizzle-orm';
import { type AnyPgColumn, customType, pgPolicy, timestamp, uuid } from 'drizzle-orm/pg-core';

export interface Point {
  lng: number;
  lat: number;
}

export const citext = customType<{ data: string }>({
  dataType: () => 'citext',
});

/** PostGIS stores longitude first. Reads come back as EWKB hex and are parsed here. */
export const geographyPoint = customType<{ data: Point; driverData: string }>({
  dataType: () => 'geography(Point, 4326)',
  toDriver: ({ lng, lat }) => `SRID=4326;POINT(${String(lng)} ${String(lat)})`,
  fromDriver: (value) => parseEwkbPoint(value),
});

export function parseEwkbPoint(hex: string): Point {
  const bytes = Buffer.from(hex, 'hex');
  const littleEndian = bytes.readUInt8(0) === 1;
  const type = littleEndian ? bytes.readUInt32LE(1) : bytes.readUInt32BE(1);
  const hasSrid = (type & 0x20000000) !== 0;
  const offset = hasSrid ? 9 : 5;
  const read = (at: number) => (littleEndian ? bytes.readDoubleLE(at) : bytes.readDoubleBE(at));
  return { lng: read(offset), lat: read(offset + 8) };
}

export const id = () => uuid('id').primaryKey().defaultRandom();

export const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

/** Renders `column IN ('a', 'b')` for CHECK constraints. Values come from code constants only. */
export function oneOf(column: AnyPgColumn, values: readonly string[]): SQL {
  const list = values.map((value) => `'${value.replaceAll("'", "''")}'`).join(', ');
  return sql`${column} IN (${sql.raw(list)})`;
}

const currentTenant = sql`NULLIF(current_setting('app.tenant_id', true), '')::uuid`;

/** The isolation policy every city table carries (docs/02-modelo-de-datos.md). */
export function tenantIsolation(tenantId: AnyPgColumn) {
  return pgPolicy('tenant_isolation', {
    for: 'all',
    using: sql`${tenantId} = ${currentTenant}`,
    withCheck: sql`${tenantId} = ${currentTenant}`,
  });
}
