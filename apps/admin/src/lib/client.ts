import { createApiClient } from './api';

const baseUrl = process.env.NEXT_PUBLIC_API_URL;
if (!baseUrl) throw new Error('Falta la variable de entorno NEXT_PUBLIC_API_URL');

/** The API client of the running panel. Tests build their own with a scripted fetch. */
export const api = createApiClient({ baseUrl });
