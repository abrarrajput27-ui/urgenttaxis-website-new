import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { POST as adminPost } from '../../app/api/admin/fare-config/route';
import { POST as publicCalculateFarePost } from '../../app/api/public/calculate-fare/route';
import { calculateAuthoritativeFare } from './master-fare-engine';
import { DEFAULT_CENTRAL_FARE_CONFIG, CentralFareConfig } from './demand-surge';
import { calculateOneWayAllInclusiveFare, setActiveCentralConfig } from '../pricing';

async function run() {
  process.env.NEXT_PUBLIC_SUPABASE_URL = '';
  process.env.SUPABASE_URL = '';
  process.env.SUPABASE_SERVICE_ROLE_KEY = '';
  process.env.ALLOW_MEMORY_FARE_FALLBACK = 'true';

  const cfg: CentralFareConfig = structuredClone(DEFAULT_CENTRAL_FARE_CONFIG);
  cfg.standardMatrix = { normal: 20, weekend: 30, festival: 50, festivalWeekend: 80 };
  cfg.lowDemandMatrix = { normal: 60, weekend: 70, festival: 80, festivalWeekend: 80 };

  // Publish in isolated memory
  const pubRes = await adminPost(
    new NextRequest('http://127.0.0.1:3103/api/admin/fare-config', {
      method: 'POST',
      body: JSON.stringify({ action: 'approve_publish', config: cfg, reason: 'Standard 20% vs Low-Demand 60% test' }),
    }),
  );
  assert.equal(pubRes.status, 200);
  const { activeConfig } = await pubRes.json();
  setActiveCentralConfig(activeConfig);

  const cases = [
    { label: 'STANDARD_OUTBOUND', origin: 'Delhi NCR', destination: 'Jaipur', expectedCat: 'STANDARD', expectedPct: 20 },
    { label: 'STANDARD_RETURN', origin: 'Jaipur', destination: 'Delhi NCR', expectedCat: 'STANDARD', expectedPct: 20 },
    { label: 'LOW_DEMAND_OUTBOUND', origin: 'Delhi NCR', destination: 'Munsiyari', expectedCat: 'LOW_DEMAND', expectedPct: 60 },
    { label: 'LOW_DEMAND_RETURN', origin: 'Munsiyari', destination: 'Delhi NCR', expectedCat: 'LOW_DEMAND', expectedPct: 60 },
  ];

  for (const c of cases) {
    const reqBody = {
      serviceType: 'one_way' as const,
      categoryId: 'sedan',
      origin: c.origin,
      destination: c.destination,
      actualDistanceKm: 280,
      pickupDateTime: '2026-12-16T10:00:00+05:30', // Wednesday Normal Day
    };
    const apiRes = await (
      await publicCalculateFarePost(
        new NextRequest('http://127.0.0.1:3103/api/public/calculate-fare', {
          method: 'POST',
          body: JSON.stringify(reqBody),
        }),
      )
    ).json();
    const bookRes = calculateAuthoritativeFare({ ...reqBody, centralConfig: activeConfig });

    assert.equal(apiRes.fare.demandSurge.demandCategory, c.expectedCat, `${c.label} classification mismatch`);
    assert.equal(apiRes.fare.demandSurge.adjustmentPercent, c.expectedPct, `${c.label} surge % mismatch`);
    assert.equal(apiRes.fare.customerPayable, bookRes.finalFare, `${c.label} API vs Book mismatch`);

    console.log(c.label, {
      classification: apiRes.fare.demandSurge.demandCategory,
      selectedMatrix: apiRes.fare.demandSurge.tierLabel,
      surgePercent: apiRes.fare.demandSurge.adjustmentPercent,
      finalFare: apiRes.fare.customerPayable,
      configVersion: apiRes.fare.configVersion,
    });
  }

  // Also verify client helper matches Standard 20%
  const clientOw = calculateOneWayAllInclusiveFare({
    categoryId: 'sedan',
    distanceKm: 280,
    pickup: 'Delhi NCR',
    drop: 'Jaipur',
    travelDate: '2026-12-16T10:00:00+05:30',
  });
  assert.equal(clientOw.surgePercent, 20);
  console.log('CLIENT_STANDARD_CHECK', { surgePercent: clientOw.surgePercent, totalFare: clientOw.totalFare });
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
