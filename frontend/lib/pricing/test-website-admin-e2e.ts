import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { GET as adminGet, POST as adminPost } from '../../app/api/admin/fare-config/route';
import { GET as publicFareConfigGet } from '../../app/api/public/fare-config/route';
import { POST as publicCalculateFarePost } from '../../app/api/public/calculate-fare/route';
import { calculateAuthoritativeFare } from './master-fare-engine';
import { DEFAULT_CENTRAL_FARE_CONFIG, CentralFareConfig } from './demand-surge';

async function run() {
  process.env.NEXT_PUBLIC_SUPABASE_URL = '';
  process.env.SUPABASE_URL = '';
  process.env.SUPABASE_SERVICE_ROLE_KEY = '';
  process.env.ALLOW_MEMORY_FARE_FALLBACK = 'true';

  const tripNormal = {
    serviceType: 'one_way' as const,
    categoryId: 'sedan',
    origin: 'Delhi NCR',
    destination: 'Jaipur',
    pickupDateTime: '2026-12-16T10:00:00+05:30',
  };
  const tripWeekend = { ...tripNormal, pickupDateTime: '2026-12-19T10:00:00+05:30' };
  const tripFestWeekend = { ...tripNormal, pickupDateTime: '2026-12-26T10:00:00+05:30' };

  // 1. Baseline
  const baseState = await (await adminGet()).json();
  const baseVersion = baseState.activeConfig.version;
  const baseCalc = await (
    await publicCalculateFarePost(
      new NextRequest('http://127.0.0.1:3103/api/public/calculate-fare', {
        method: 'POST',
        body: JSON.stringify(tripNormal),
      }),
    )
  ).json();
  assert.equal(baseCalc.fare.demandSurge.adjustmentPercent, 30);
  const baseFare = baseCalc.fare.customerPayable;
  console.log('1_BASELINE', { version: baseVersion, normalPercent: 30, fare: baseFare });

  // 2. Save Draft (+45% normal, +55% weekend) in Website Main Admin -> Public fares MUST remain unchanged
  const nextCfg: CentralFareConfig = structuredClone(DEFAULT_CENTRAL_FARE_CONFIG);
  nextCfg.standardMatrix = { normal: 45, weekend: 55, festival: 85, festivalWeekend: 95 };

  const draftRes = await adminPost(
    new NextRequest('http://127.0.0.1:3103/api/admin/fare-config', {
      method: 'POST',
      body: JSON.stringify({ action: 'save_draft', config: nextCfg, reason: 'Admin draft +45%' }),
    }),
  );
  assert.equal(draftRes.status, 200);

  const calcAfterDraft = await (
    await publicCalculateFarePost(
      new NextRequest('http://127.0.0.1:3103/api/public/calculate-fare', {
        method: 'POST',
        body: JSON.stringify(tripNormal),
      }),
    )
  ).json();
  assert.equal(calcAfterDraft.fare.customerPayable, baseFare, 'Draft must NOT alter public fares');
  console.log('2_AFTER_DRAFT', { publicFare: calcAfterDraft.fare.customerPayable, version: calcAfterDraft.fare.configVersion });

  // 3. Publish in Website Main Admin -> All surfaces must update
  const pubRes = await adminPost(
    new NextRequest('http://127.0.0.1:3103/api/admin/fare-config', {
      method: 'POST',
      body: JSON.stringify({ action: 'approve_publish', config: nextCfg, reason: 'Admin publish +45%/+55%' }),
    }),
  );
  assert.equal(pubRes.status, 200);
  const pubJson = await pubRes.json();
  const pubVersion = pubJson.activeConfig.version;

  const pubConfig = await (await publicFareConfigGet()).json();
  const calcNormal = await (
    await publicCalculateFarePost(
      new NextRequest('http://127.0.0.1:3103/api/public/calculate-fare', {
        method: 'POST',
        body: JSON.stringify(tripNormal),
      }),
    )
  ).json();
  const bookEngine = calculateAuthoritativeFare({ ...tripNormal, centralConfig: pubConfig.activeConfig });

  assert.equal(pubConfig.activeConfig.version, pubVersion);
  assert.equal(calcNormal.fare.configVersion, pubVersion);
  assert.equal(calcNormal.fare.customerPayable, bookEngine.finalFare);
  assert.equal(calcNormal.fare.demandSurge.adjustmentPercent, 45);
  console.log('3_AFTER_PUBLISH', {
    version: pubVersion,
    normalPercent: calcNormal.fare.demandSurge.adjustmentPercent,
    calcApiFare: calcNormal.fare.customerPayable,
    bookEngineFare: bookEngine.finalFare,
  });

  // 4. Weekend (+55%) & Festival + Weekend (+95%) precedence
  const calcWk = await (
    await publicCalculateFarePost(
      new NextRequest('http://127.0.0.1:3103/api/public/calculate-fare', {
        method: 'POST',
        body: JSON.stringify(tripWeekend),
      }),
    )
  ).json();
  const calcFw = await (
    await publicCalculateFarePost(
      new NextRequest('http://127.0.0.1:3103/api/public/calculate-fare', {
        method: 'POST',
        body: JSON.stringify(tripFestWeekend),
      }),
    )
  ).json();
  assert.equal(calcWk.fare.demandSurge.adjustmentPercent, 55);
  assert.equal(calcFw.fare.demandSurge.adjustmentPercent, 95);
  console.log('4_PRECEDENCE', {
    weekendPercent: calcWk.fare.demandSurge.adjustmentPercent,
    weekendFare: calcWk.fare.customerPayable,
    festWeekendPercent: calcFw.fare.demandSurge.adjustmentPercent,
    festWeekendFare: calcFw.fare.customerPayable,
  });

  // 5. Publish a 2nd version, then Rollback to `pubVersion`
  const v2Cfg: CentralFareConfig = structuredClone(nextCfg);
  v2Cfg.standardMatrix.normal = 50;
  const pub2 = await (
    await adminPost(
      new NextRequest('http://127.0.0.1:3103/api/admin/fare-config', {
        method: 'POST',
        body: JSON.stringify({ action: 'approve_publish', config: v2Cfg, reason: 'Bump to 50%' }),
      }),
    )
  ).json();
  assert.equal(pub2.activeConfig.standardMatrix.normal, 50);

  const rbRes = await adminPost(
    new NextRequest('http://127.0.0.1:3103/api/admin/fare-config', {
      method: 'POST',
      body: JSON.stringify({ action: 'rollback', targetVersion: pubVersion, reason: 'Rollback to 45%' }),
    }),
  );
  assert.equal(rbRes.status, 200);
  const calcAfterRb = await (
    await publicCalculateFarePost(
      new NextRequest('http://127.0.0.1:3103/api/public/calculate-fare', {
        method: 'POST',
        body: JSON.stringify(tripNormal),
      }),
    )
  ).json();
  assert.equal(calcAfterRb.fare.customerPayable, calcNormal.fare.customerPayable);
  console.log('5_AFTER_ROLLBACK', {
    version: calcAfterRb.fare.configVersion,
    normalPercent: calcAfterRb.fare.demandSurge.adjustmentPercent,
    fare: calcAfterRb.fare.customerPayable,
  });

  // 6. Persistence Failure -> HTTP 500 & retains previous active config!
  delete process.env.ALLOW_MEMORY_FARE_FALLBACK;
  const failRes = await adminPost(
    new NextRequest('http://127.0.0.1:3103/api/admin/fare-config', {
      method: 'POST',
      body: JSON.stringify({ action: 'approve_publish', config: v2Cfg, reason: 'Should fail cleanly' }),
    }),
  );
  assert.equal(failRes.status, 500);
  const failJson = await failRes.json();
  assert.equal(failJson.ok, false);
  const retained = await (await adminGet()).json();
  assert.equal(retained.activeConfig.standardMatrix.normal, 45, 'Failed publish must retain prior active config');
  console.log('6_PERSISTENCE_FAILURE', { status: failRes.status, retainedNormal: retained.activeConfig.standardMatrix.normal });
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
