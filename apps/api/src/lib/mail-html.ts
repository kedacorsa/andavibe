// The HTML part of an email, built from its text so both always say the same (D-059).
// Every piece of text is escaped; the only link is the one the API built itself.

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);
}

const BUTTON_STYLE =
  'display:inline-block;padding:12px 20px;border-radius:6px;background:#00A86B;' +
  'color:#ffffff;font-weight:bold;text-decoration:none';

/**
 * Turns the text of an email into simple HTML: one paragraph per block, and the block that
 * is only the link becomes a button, with the link written below for mail apps without it.
 */
export function htmlFromText(input: { text: string; link: string; button: string }): string {
  if (!/^https?:\/\//.test(input.link)) throw new Error('Mail links must be http or https');
  const href = escapeHtml(input.link);
  const blocks = input.text.split(/\n{2,}/).map((block) => {
    if (block.trim() === input.link) {
      return (
        `<p><a href="${href}" style="${BUTTON_STYLE}">${escapeHtml(input.button)}</a></p>` +
        `<p style="font-size:12px;color:#555555">${href}</p>`
      );
    }
    return `<p>${escapeHtml(block).replace(/\n/g, '<br>')}</p>`;
  });
  return (
    '<!doctype html><html><body style="font-family:Arial,sans-serif;line-height:1.5;color:#0D2B1F">' +
    blocks.join('') +
    '</body></html>'
  );
}
