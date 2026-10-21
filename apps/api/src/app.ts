import express from 'express';

export function createApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');

  app.get('/', (_req, res) => {
    res.json({ data: { name: 'andavibe-api' } });
  });

  return app;
}
