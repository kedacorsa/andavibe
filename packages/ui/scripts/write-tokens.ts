import { writeFileSync } from 'node:fs';
import { renderDefaultTokens } from '../src/tokens';

writeFileSync(new URL('../src/tokens.css', import.meta.url), renderDefaultTokens());
