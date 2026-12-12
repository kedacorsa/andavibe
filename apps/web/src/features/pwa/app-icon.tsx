import { VERDE_PACIFICO } from '@andavibe/shared';
import { ImageResponse } from 'next/og';

const { colors } = VERDE_PACIFICO;

/**
 * Provisional icon while there is no logo (D-083): an orange-dotted green pin on the dark green
 * of the Cali theme. `maskable` fills the square and keeps the pin inside the safe zone, since
 * the phone cuts its own shape; the regular one has rounded corners.
 */
export function appIcon(size: number, { maskable = false } = {}): ImageResponse {
  const pin = Math.round(size * (maskable ? 0.5 : 0.66));
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: colors.dark,
        borderRadius: maskable ? 0 : Math.round(size * 0.22),
      }}
    >
      <svg width={pin} height={pin} viewBox="0 0 24 24">
        <path
          d="M12 1.5C7.86 1.5 4.5 4.86 4.5 9c0 5.6 7.5 13.5 7.5 13.5S19.5 14.6 19.5 9c0-4.14-3.36-7.5-7.5-7.5z"
          fill={colors.primary}
        />
        <circle cx="12" cy="9" r="3" fill={colors.cta} />
      </svg>
    </div>,
    { width: size, height: size },
  );
}
