// Settings of the public site. Only NEXT_PUBLIC_ values reach the browser (control 1).

/** The pilot city: the root sends visitors here until there is a city picker. */
export const DEFAULT_CITY = 'cali';

/** Where the server reads the API from. Server only. */
export function apiUrl(): string {
  const value = process.env.API_URL;
  if (!value) throw new Error('Falta la variable de entorno API_URL');
  return value;
}

/** Cloudinary cloud of the images; empty in local work without an account (D-070). */
export const CLOUDINARY_CLOUD_NAME = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ?? '';
