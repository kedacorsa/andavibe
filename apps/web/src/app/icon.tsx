import { appIcon } from '../features/pwa/app-icon';

// Tab icon, from the same provisional mark as the app icons (D-083).
export const size = { width: 32, height: 32 };
export const contentType = 'image/png';

export default function Icon() {
  return appIcon(32);
}
