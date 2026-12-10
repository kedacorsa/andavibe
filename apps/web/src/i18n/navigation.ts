import { createNavigation } from 'next-intl/navigation';
import { routing } from './routing';

/** Links and redirects that know the translated segments of each locale. */
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing);
