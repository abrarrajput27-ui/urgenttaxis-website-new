'use client';

import { useEffect, useState } from 'react';
import type { CentralFareConfig } from './demand-surge';
import { getActiveCentralConfig, setActiveCentralConfig } from '../pricing';

/**
 * Fetches the latest published activeConfig from /api/public/fare-config
 * on mount so client widgets reflect Admin Central Fare Manager updates
 * without requiring a code rebuild. Draft configs are never returned.
 */
export function useCentralFareConfig(): CentralFareConfig {
  const [config, setConfig] = useState<CentralFareConfig>(() => getActiveCentralConfig());

  useEffect(() => {
    let cancelled = false;
    fetch('/api/public/fare-config', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.ok && data?.activeConfig) {
          setActiveCentralConfig(data.activeConfig as CentralFareConfig);
          setConfig(data.activeConfig as CentralFareConfig);
        }
      })
      .catch(() => {
        // Keep baseline/current active config safely on transient network error
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return config;
}
