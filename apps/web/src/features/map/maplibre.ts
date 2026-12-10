/**
 * MapLibre 6 starts its worker from a file next to its own module, which the bundler does not
 * copy. Referencing the file here makes Next.js serve it, and MapLibre is told where it is.
 */
export async function loadMapLibre() {
  const maplibregl = await import('maplibre-gl');
  maplibregl.setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href);
  return maplibregl;
}
