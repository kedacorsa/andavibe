import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { messages } from '../lib/messages';
import HomePage from './page';

describe('HomePage', () => {
  it('renders its texts from the Spanish messages', () => {
    const html = renderToStaticMarkup(<HomePage />);

    expect(html).toContain(messages.es.home.title);
    expect(html).toContain(messages.es.home.status);
  });
});
