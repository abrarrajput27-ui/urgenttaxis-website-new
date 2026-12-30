'use client';

import { ReactNode } from 'react';
import { trackPhoneCall, trackWhatsAppClick } from '@/lib/analytics';

interface TrackedAnchorProps {
  href: string;
  kind: 'call' | 'whatsapp';
  pageType: string;
  className?: string;
  target?: string;
  rel?: string;
  ariaLabel?: string;
  children: ReactNode;
}

export default function TrackedAnchor({
  href,
  kind,
  pageType,
  className,
  target,
  rel,
  ariaLabel,
  children,
}: TrackedAnchorProps) {
  return (
    <a
      href={href}
      target={target}
      rel={rel}
      aria-label={ariaLabel}
      className={className}
      onClick={() => {
        if (kind === 'call') trackPhoneCall(pageType);
        else trackWhatsAppClick(pageType);
      }}
    >
      {children}
    </a>
  );
}
