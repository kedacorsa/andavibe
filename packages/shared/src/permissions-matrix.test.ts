import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Action, can, PERMISSIONS, type StaffRole } from './permissions';

/**
 * The matrix in docs/05-permisos.md and permissions.ts must say the same (rule 6). This
 * reads the staff tables of the doc and compares every cell with `can`.
 */

const doc = readFileSync(new URL('../../../docs/05-permisos.md', import.meta.url), 'utf8');

/** Each row of the doc, by its text, and the actions of permissions.ts it stands for. */
const ROWS: Record<string, { allowed: Action; own?: Action } | null> = {
  // Lugares, escapadas y rutas
  'Ver borradores y archivados': { allowed: 'content.viewDrafts' },
  'Crear y editar': { allowed: 'content.edit' },
  'Publicar y despublicar': { allowed: 'content.publish' },
  Archivar: { allowed: 'content.archive' },
  'Borrar definitivamente': { allowed: 'content.delete' },
  // Agenda
  'Crear y editar eventos': { allowed: 'events.edit' },
  'Aprobar o rechazar la cola': { allowed: 'events.review' },
  'Pegar contenido para extraer': { allowed: 'events.ingest' },
  'Administrar fuentes de agenda': { allowed: 'eventSources.manage' },
  // Medios. "Propio" is media.deleteOwn; "Sí", media.deleteAny as well.
  'Subir imágenes': { allowed: 'media.upload' },
  'Editar crédito, licencia y texto alternativo': { allowed: 'media.edit' },
  'Borrar una imagen sin uso': { allowed: 'media.deleteAny', own: 'media.deleteOwn' },
  // Ciudad
  'Ver el tablero': { allowed: 'dashboard.view' },
  'Administrar zonas': { allowed: 'zones.manage' },
  'Invitar, cambiar rol y quitar miembros': { allowed: 'members.manage' },
  'Ver estadísticas': { allowed: 'stats.view' },
  'Ver la bitácora': { allowed: 'audit.view' },
  'Cambiar ajustes de la ciudad': { allowed: 'settings.manage' },
  // Plataforma
  'Crear, pausar y editar ciudades': { allowed: 'platform.tenants' },
  'Administrar categorías globales': { allowed: 'platform.categories' },
  'Ver la bitácora global': { allowed: 'platform.audit' },
  // Only directly in the database, never through the API: no action on purpose.
  'Dar o quitar la marca de superadmin': null,
};

const SECTIONS = ['Lugares, escapadas y rutas', 'Agenda', 'Medios', 'Ciudad', 'Plataforma'];
const ROLE_NAMES: Record<string, StaffRole> = {
  Editor: 'editor',
  Admin: 'admin',
  Superadmin: 'superadmin',
};

interface Cell {
  section: string;
  row: string;
  role: StaffRole;
  value: string;
}

/** The cells of the staff tables: section, row text, role and what the cell says. */
function readMatrix(): Cell[] {
  const cells: Cell[] = [];
  for (const section of SECTIONS) {
    const start = doc.indexOf(`### ${section}\n`);
    if (start === -1) throw new Error(`Section "${section}" missing in 05-permisos.md`);
    const end = doc.indexOf('\n#', start + 4);
    const lines = doc
      .slice(start, end === -1 ? undefined : end)
      .split('\n')
      .filter((line) => line.startsWith('|'));
    const split = (line: string) =>
      line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim());
    const [header = '', , ...rows] = lines;
    const roles = split(header).slice(1);
    for (const line of rows) {
      const [row = '', ...values] = split(line);
      roles.forEach((name, index) => {
        const role = ROLE_NAMES[name];
        if (!role) throw new Error(`Unknown role column "${name}" in ${section}`);
        cells.push({ section, row, role, value: values[index] ?? '' });
      });
    }
  }
  return cells;
}

const matrix = readMatrix();

describe('docs/05-permisos.md and permissions.ts agree (rule 6)', () => {
  it('reads every staff table of the doc', () => {
    expect(new Set(matrix.map((cell) => cell.section))).toEqual(new Set(SECTIONS));
    expect(matrix.length).toBeGreaterThan(40);
  });

  it('knows every row of the doc', () => {
    const unknown = [...new Set(matrix.map((cell) => cell.row))].filter((row) => !(row in ROWS));
    expect(unknown).toEqual([]);
  });

  it('gives each role exactly what each cell says', () => {
    const mismatches: string[] = [];
    for (const { row, role, value } of matrix) {
      const actions = ROWS[row];
      if (!actions) continue;
      const expected = {
        allowed: value === 'Sí',
        own: value === 'Sí' || value === 'Propio',
      };
      if (!['Sí', 'Propio', ''].includes(value)) mismatches.push(`${row}: unknown cell "${value}"`);
      if (can(role, actions.allowed) !== expected.allowed) {
        mismatches.push(
          `${row} / ${role}: ${actions.allowed} should be ${String(expected.allowed)}`,
        );
      }
      if (actions.own && can(role, actions.own) !== expected.own) {
        mismatches.push(`${row} / ${role}: ${actions.own} should be ${String(expected.own)}`);
      }
      if (!actions.own && value === 'Propio') {
        mismatches.push(`${row} / ${role}: "Propio" without an own action`);
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('has a row in the doc for every action of permissions.ts', () => {
    const inDoc = new Set(
      matrix.flatMap(({ row }) => {
        const actions = ROWS[row];
        return actions ? [actions.allowed, ...(actions.own ? [actions.own] : [])] : [];
      }),
    );
    const missing = (Object.keys(PERMISSIONS) as Action[]).filter((action) => !inDoc.has(action));
    expect(missing).toEqual([]);
  });

  it('never lets the API give the superadmin mark', () => {
    const row = matrix.find((cell) => cell.row === 'Dar o quitar la marca de superadmin');
    expect(row?.value).toBe('Solo directo en la base, nunca por la API');
  });
});
