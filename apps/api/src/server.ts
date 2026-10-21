import { createApp } from './app';
import { logger } from './lib/logger';

const port = Number(process.env.API_PORT);
if (!Number.isInteger(port) || port <= 0) {
  throw new Error('API_PORT must be set to a valid port number');
}

createApp().listen(port, () => {
  logger.info({ port }, 'api listening');
});
