import { describe, expect, it } from 'vitest';
import { escapeHtml, htmlFromText } from './mail-html';

const LINK = 'http://localhost:3001/ingresar/invitacion?token=abc_DEF-123';

describe('htmlFromText (D-059)', () => {
  it('turns the link block into a button and keeps the link written below', () => {
    const html = htmlFromText({
      text: `Hola:\n\nTe invitaron a Cali.\n\n${LINK}\n\nSi no esperabas esto, ignóralo.`,
      link: LINK,
      button: 'Aceptar invitación',
    });

    expect(html).toContain(`<a href="${LINK}"`);
    expect(html).toContain('>Aceptar invitación</a>');
    expect(html).toContain('<p>Te invitaron a Cali.</p>');
    expect(html).toContain('ignóralo');
  });

  it('escapes every piece of text', () => {
    const html = htmlFromText({ text: `<b>"x"</b> & 'y'\n\n${LINK}`, link: LINK, button: '<i>' });

    expect(html).toContain('&lt;b&gt;&quot;x&quot;&lt;/b&gt; &amp; &#39;y&#39;');
    expect(html).toContain('&lt;i&gt;');
    expect(escapeHtml('<')).toBe('&lt;');
  });

  it('refuses a link that is not http or https', () => {
    expect(() => htmlFromText({ text: 'x', link: 'javascript:alert(1)', button: 'x' })).toThrow();
  });
});
