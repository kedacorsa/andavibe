import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { formatMail, linksOf, newestMailFile, readNewestMail } from './mail-file';

const LINK = 'http://localhost:3001/ingresar/invitacion?token=abc_DEF-123';

describe('pnpm mail:last (D-059)', () => {
  it('picks the newest email by the time in its name', () => {
    expect(newestMailFile(['900-a.json', '1000-b.json', 'notes.txt', '20-c.json'])).toBe(
      '1000-b.json',
    );
    expect(newestMailFile([])).toBeNull();
  });

  it('gives each link whole, on its own line', () => {
    expect(linksOf(`Abre este enlace:\n\n${LINK}\n\nGracias.`)).toEqual([LINK]);
  });

  it('reads the newest file with its accents', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'mail-'));
    try {
      const mail = {
        from: 'AndaVibe',
        to: 'ana@andavibe.test',
        subject: 'Invitación',
        text: `Hola:\n\n${LINK}`,
      };
      await writeFile(join(folder, '1-old.json'), JSON.stringify({ ...mail, subject: 'Vieja' }));
      await writeFile(join(folder, '2-new.json'), JSON.stringify(mail), 'utf8');

      const shown = await readNewestMail(pathToFileURL(`${folder}/`));

      expect(shown).toBe(formatMail(mail, '2-new.json'));
      expect(shown).toContain('Asunto: Invitación');
      expect(shown?.split('\n')).toContain(LINK);
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });
});
