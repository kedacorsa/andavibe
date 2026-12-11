import { notFound } from 'next/navigation';
import { appIcon } from '../../../features/pwa/app-icon';

/** The icons the manifest lists (D-083), made once at build time. */
const ICONS = {
  'icon-192.png': { size: 192, maskable: false },
  'icon-512.png': { size: 512, maskable: false },
  'maskable-512.png': { size: 512, maskable: true },
} as const;

export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(ICONS).map((file) => ({ file }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const icon = file in ICONS ? ICONS[file as keyof typeof ICONS] : null;
  if (!icon) notFound();
  return appIcon(icon.size, { maskable: icon.maskable });
}
