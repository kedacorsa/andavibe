'use client';

import { MAP_STYLE_URL } from '@andavibe/ui';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Icon } from '../../components/icon';
import { distance } from '../../lib/format';
import { nearest, type Point } from '../../lib/geo';
import { loadMapLibre } from './maplibre';
import { MAP_LAYERS, type MapLayer, type MapPin } from './map-pin';

type MapLibre = Awaited<ReturnType<typeof loadMapLibre>>;
type GeoState = 'idle' | 'locating' | 'denied' | 'unsupported' | 'found';

/** Places in the call-to-action color, getaways in the primary one; both are shapes, not text. */
const LAYER_COLOR: Record<MapLayer, string> = {
  place: '--av-color-cta',
  getaway: '--av-color-primary',
};
const NEAREST_COUNT = 5;
const GEO_TIMEOUT_MS = 10_000;

function themeColor(variable: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
}

/** A popup with the name as a link, built from DOM nodes: no content becomes HTML. */
function popupContent(pin: MapPin, openLabel: string): HTMLElement {
  const box = document.createElement('div');
  const name = document.createElement('p');
  name.textContent = pin.name;
  name.className = 'font-medium';
  const link = document.createElement('a');
  link.href = pin.href;
  link.textContent = openLabel;
  link.className = 'text-sm underline underline-offset-4';
  box.append(name, link);
  return box;
}

/**
 * The full map of a city (D-065): places and getaways as layers that can be switched off, and
 * "near me" with the browser's location. The location never leaves the browser.
 */
export function CityMap({
  center,
  zoom,
  pins,
  label,
}: {
  center: Point;
  zoom: number;
  pins: MapPin[];
  label: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<import('maplibre-gl').Map | null>(null);
  const lib = useRef<MapLibre | null>(null);
  const markers = useRef<{ layer: MapLayer; marker: import('maplibre-gl').Marker }[]>([]);
  const userMarker = useRef<import('maplibre-gl').Marker | null>(null);
  const [visible, setVisible] = useState<Record<MapLayer, boolean>>({ place: true, getaway: true });
  const [failed, setFailed] = useState(false);
  const [geo, setGeo] = useState<GeoState>('idle');
  const [here, setHere] = useState<Point | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadMapLibre()
      .then((maplibregl) => {
        if (cancelled || !container.current) return;
        lib.current = maplibregl;
        const created = new maplibregl.Map({
          container: container.current,
          style: MAP_STYLE_URL,
          center: [center.lng, center.lat],
          zoom,
          attributionControl: { compact: false },
          cooperativeGestures: true,
        });
        created.addControl(new maplibregl.NavigationControl({ showCompass: false }));
        created.on('error', () => {
          setFailed(true);
        });
        markers.current = pins.map((pin) => ({
          layer: pin.layer,
          marker: new maplibregl.Marker({ color: themeColor(LAYER_COLOR[pin.layer]) })
            .setLngLat([pin.lng, pin.lat])
            .setPopup(
              new maplibregl.Popup({ offset: 24 }).setDOMContent(
                popupContent(pin, t('mapPage.openPage')),
              ),
            )
            .addTo(created),
        }));
        map.current = created;
      })
      .catch(() => {
        setFailed(true);
      });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
    // The pins and the center come from the server once per page; labels follow the locale.
  }, [center.lat, center.lng, zoom, pins, t]);

  useEffect(() => {
    for (const { layer, marker } of markers.current) {
      marker.getElement().style.display = visible[layer] ? '' : 'none';
    }
  }, [visible]);

  function locate() {
    if (!('geolocation' in navigator)) {
      setGeo('unsupported');
      return;
    }
    setGeo('locating');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const point = { lat: position.coords.latitude, lng: position.coords.longitude };
        setHere(point);
        setGeo('found');
        const current = map.current;
        const maplibregl = lib.current;
        if (!current || !maplibregl) return;
        userMarker.current?.remove();
        userMarker.current = new maplibregl.Marker({ color: themeColor('--av-color-dark') })
          .setLngLat([point.lng, point.lat])
          .addTo(current);
        current.flyTo({ center: [point.lng, point.lat], zoom: 14 });
      },
      () => {
        setGeo('denied');
      },
      { timeout: GEO_TIMEOUT_MS, maximumAge: 60_000 },
    );
  }

  const closest = here
    ? nearest(
        here,
        pins.filter((pin) => visible[pin.layer]),
        NEAREST_COUNT,
      )
    : [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <fieldset className="flex flex-wrap gap-3">
          <legend className="sr-only">{t('mapPage.layers')}</legend>
          {MAP_LAYERS.map((layer) => (
            <label
              key={layer}
              className="flex items-center gap-2 rounded-full border border-dark/20 bg-white px-3 py-1.5 text-sm"
            >
              <input
                type="checkbox"
                checked={visible[layer]}
                onChange={(event) => {
                  setVisible((current) => ({ ...current, [layer]: event.target.checked }));
                }}
                className="h-4 w-4 accent-dark"
              />
              <span
                aria-hidden="true"
                className={`h-3 w-3 rounded-full ${layer === 'place' ? 'bg-cta' : 'bg-primary'}`}
              />
              {t(layer === 'place' ? 'mapPage.places' : 'mapPage.getaways')}
            </label>
          ))}
        </fieldset>
        <button
          type="button"
          onClick={locate}
          disabled={geo === 'locating' || failed}
          className="flex items-center gap-1.5 rounded-xl bg-dark px-4 py-2 text-sm font-medium text-surface disabled:opacity-60"
        >
          <Icon name="navigation" className="h-4 w-4" />
          {t('mapPage.nearMe')}
        </button>
      </div>

      <p role="status" className="text-sm empty:hidden">
        {geo === 'locating' ? t('mapPage.locating') : null}
        {geo === 'denied' ? t('mapPage.denied') : null}
        {geo === 'unsupported' ? t('mapPage.unsupported') : null}
      </p>

      {failed ? (
        <p role="alert" className="rounded-xl border border-dark/20 bg-white p-4 text-sm">
          {t('map.error')}
        </p>
      ) : (
        <div
          ref={container}
          role="region"
          aria-label={label}
          className="h-[60dvh] min-h-80 w-full overflow-hidden rounded-2xl border border-dark/10"
        />
      )}

      {closest.length > 0 ? (
        <section aria-labelledby="nearest" className="rounded-2xl bg-white p-4">
          <h2 id="nearest" className="font-heading text-lg">
            {t('mapPage.nearest')}
          </h2>
          <ol className="mt-2 divide-y divide-dark/10">
            {closest.map(({ item, meters }) => {
              const d = distance(meters, locale);
              return (
                <li key={`${item.layer}-${item.slug}`} className="flex justify-between gap-3 py-2">
                  <a href={item.href} className="font-medium underline-offset-4 hover:underline">
                    {item.name}
                  </a>
                  <span className="shrink-0 text-sm text-dark/80">
                    {t(`time.${d.key}`, d.values)}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}
    </div>
  );
}
