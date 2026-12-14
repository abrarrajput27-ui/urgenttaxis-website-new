'use client';

import { useEffect } from 'react';
import type { CentralFareConfig } from '@/lib/pricing/demand-surge';
import { setActiveCentralConfig } from '@/lib/pricing';

export default function CentralFareHydrator({ config }: { config: CentralFareConfig }) {
  // Synchronously seed active config for initial client render
  setActiveCentralConfig(config);

  useEffect(() => {
    setActiveCentralConfig(config);
  }, [config]);

  return null;
}
