import en from '../messages/en.json';
import es from '../messages/es.json';

// Every locale must match the Spanish shape; messages.test.ts checks the keys at runtime too.
export const messages = { es, en } satisfies Record<string, typeof es>;
