'use client';

import { useSiteSettings } from '@/lib/hooks/use-site-settings';
import { cn } from '@/lib/utils';

interface SiteLogoProps {
  /** Size and shape classes, e.g. "h-7 w-7 rounded-lg". */
  className?: string;
  alt?: string;
}

/**
 * The admin-managed site logo with a safe fallback. Use this anywhere the
 * brand mark appears, so a new upload shows up in every place at once.
 */
export function SiteLogo({ className, alt = 'Betcheza' }: SiteLogoProps) {
  const { data } = useSiteSettings();
  const src = data?.logoUrl?.trim() || '/betcheza-logo.png';

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      className={cn('object-contain', className)}
      loading="eager"
      decoding="async"
    />
  );
}
