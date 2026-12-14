import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { NextRequest } from 'next/server';
import { GET as internalGet, POST as internalPost } from '../../app/api/internal/fare-config/route';
import { GET as publicFareConfigGet } from '../../app/api/public/fare-config/route';
import { POST as publicCalculateFarePost } from '../../app/api/public/calculate-fare/route';
import { DEFAULT_CENTRAL_FARE_CONFIG, INTENDED_DRAFT_FARE_CONFIG, CentralFareConfig } from './demand-surge';
import { calculateAuthoritativeFare } from './master-fare-engine';

function signHeaders(rawBody: string, tsOverride?: string, secretOverride?: string) {
  const secret = secretOverride ?? process.env.WACRM_SSO_SECRET!;
  const ts = tsOverride ?? String(Date.now());
  const sig = createHmac('sha256', secret).update(`${ts}.${rawBody}`).digest('hex');
  return {
    'x-wacrm-timestamp': ts,
    'x-wacrm-signature': sig,
    'content-type': 'application/json',
  };
}

async function run() {
  // Isolate from production Supabase: force memory store by clearing Supabase env in this test process
  process.env.NEXT_PUBLIC_SUPABASE_URL = '';
  process.env.SUPABASE_URL = '';
  process.env.SUPABASE_SERVICE_ROLE_KEY = '';
  process.env.ALLOW_MEMORY_FARE_FALLBACK = 'true';
  process.env.WACRM_SSO_SECRET = 'integration-test-hmac-secret-key';

  // 1. HMAC Security Checks
  const unauthRes = await internalGet(new NextRequest('http://127.0.0.1:3103/api/internal/fare-config'));
  assert.equal(unauthRes.status, 401, 'Missing HMAC must return 401');

  const badSigRes = await internalGet(
    new NextRequest('http://127.0.0.1:3103/api/internal/fare-config', {
      headers: signHeaders('', undefined, 'wrong-secret'),
    }),
  );
  assert.equal(badSigRes.status, 401, 'Wrong HMAC signature must return 401');

  const expiredTs = String(Date.now() - 10 * 60 * 1000);
  const expiredRes = await internalGet(
    new NextRequest('http://127.0.0.1:3103/api/internal/fare-config', {
      headers: signHeaders('', expiredTs),
    }),
  );
  assert.equal(expiredRes.status, 401, 'Expired HMAC timestamp must return 401');

  // 2. Baseline Public Fare Config & Calculate-Fare
  const pub0 = await (await publicFareConfigGet()).json();
  const baselineVersion = pub0.activeConfig.version;

  const calcReqBody = {
    serviceType: 'round_trip',
    categoryId: 'sedan',
    origin: 'Delhi NCR',
    destination: 'Jaipur',
    actualDistanceKm: 280,
    numberOfDays: 2,
    pickupDateTime: '2026-12-16T10:00:00+05:30',
  };
  const calc0 = await (
    await publicCalculateFarePost(
      new NextRequest('http://127.0.0.1:3103/api/public/calculate-fare', {
        method: 'POST',
        body: JSON.stringify(calcReqBody),
      }),
    )
  ).json();
  assert.equal(calc0.success, true);
  const baselineFare = calc0.fare.customerPayable;

  // 3. Save Draft (Sedan ₹18/km) -> MUST NOT affect public fare
  const draftCfg: CentralFareConfig = structuredClone(DEFAULT_CENTRAL_FARE_CONFIG);
  draftCfg.vehicleRates = draftCfg.vehicleRates.map((v) =>
    v.categoryKey === 'sedan' ? { ...v, perKmRate: 18, extraKmRate: 18 } : v,
  );
  const draftBody = JSON.stringify({
    action: 'save_draft',
    actorEmail: 'owner@urgenttaxis.in',
    reason: 'Test draft isolation',
    config: draftCfg,
  });
  const draftRes = await internalPost(
    new NextRequest('http://127.0.0.1:3103/api/internal/fare-config', {
      method: 'POST',
      headers: signHeaders(draftBody),
      body: draftBody,
    }),
  );
  assert.equal(draftRes.status, 200);

  const calcAfterDraft = await (
    await publicCalculateFarePost(
      new NextRequest('http://127.0.0.1:3103/api/public/calculate-fare', {
        method: 'POST',
        body: JSON.stringify(calcReqBody),
      }),
    )
  ).json();
  assert.equal(calcAfterDraft.fare.customerPayable, baselineFare, 'Draft must NOT alter customer fares');

  // 4. Publish Live with Approved Reference Tiers (+60% / +80% / +85% / +95%) & Sedan ₹18/km
  const publishCfg: CentralFareConfig = structuredClone(draftCfg);
  publishCfg.standardMatrix = { normal: 60, weekend: 80, festival: 85, festivalWeekend: 95 };
  publishCfg.lowDemandMatrix = { normal: 60, weekend: 80, festival: 85, festivalWeekend: 95 };
  publishCfg.dayRules = publishCfg.dayRules.map((d) => ({
    ...d,
    standardNormalPercent: 60,
    standardWeekendPercent: 80,
    lowDemandNormalPercent: 60,
    lowDemandWeekendPercent: 80,
  }));

  const pubBody = JSON.stringify({
    action: 'approve_publish',
    actorEmail: 'owner@urgenttaxis.in',
    reason: 'Integration test publish +60/+80/+85/+95',
    config: publishCfg,
  });
  const pubRes = await internalPost(
    new NextRequest('http://127.0.0.1:3103/api/internal/fare-config', {
      method: 'POST',
      headers: signHeaders(pubBody),
      body: pubBody,
    }),
  );
  assert.equal(pubRes.status, 200);
  const pubJson = await pubRes.json();
  const newVersion = pubJson.activeConfig.version;
  assert.notEqual(newVersion, baselineVersion);

  // 5. Verify Public Config, Calculate-Fare API, Admin Simulator, and Engine match to the exact rupee
  const pubAfter = await (await publicFareConfigGet()).json();
  assert.equal(pubAfter.activeConfig.version, newVersion);

  const calcPublished = await (
    await publicCalculateFarePost(
      new NextRequest('http://127.0.0.1:3103/api/public/calculate-fare', {
        method: 'POST',
        body: JSON.stringify(calcReqBody),
      }),
    )
  ).json();
  assert.equal(calcPublished.fare.configVersion, newVersion);
  assert.equal(calcPublished.fare.demandSurge.adjustmentPercent, 60);
  assert.ok(calcPublished.fare.customerPayable > baselineFare);

  const simBody = JSON.stringify({
    action: 'simulate',
    actorEmail: 'owner@urgenttaxis.in',
    simulation: {
      serviceType: 'round_trip',
      categoryId: 'sedan',
      pickupLocation: 'Delhi NCR',
      dropLocation: 'Jaipur',
      actualDistanceKm: 280,
      numberOfDays: 2,
      pickupDateTime: '2026-12-16T10:00:00+05:30',
    },
  });
  const simRes = await (
    await internalPost(
      new NextRequest('http://127.0.0.1:3103/api/internal/fare-config', {
        method: 'POST',
        headers: signHeaders(simBody),
        body: simBody,
      }),
    )
  ).json();
  assert.equal(simRes.simulationResult.finalFare, calcPublished.fare.customerPayable);
  assert.equal(simRes.simulationResult.tokenAmount, calcPublished.fare.tokenAmount);
  assert.equal(simRes.simulationResult.balanceAmount, calcPublished.fare.balanceAmount);

  // Verify +80% Weekend, +85% Festival, +95% Festival+Weekend on published config
  const wk = calculateAuthoritativeFare({ ...calcReqBody, serviceType: 'round_trip', pickupDateTime: '2026-12-19T10:00:00+05:30', centralConfig: pubAfter.activeConfig });
  const fe = calculateAuthoritativeFare({ ...calcReqBody, serviceType: 'round_trip', pickupDateTime: '2026-12-23T10:00:00+05:30', centralConfig: pubAfter.activeConfig });
  const fw = calculateAuthoritativeFare({ ...calcReqBody, serviceType: 'round_trip', pickupDateTime: '2026-12-26T10:00:00+05:30', centralConfig: pubAfter.activeConfig });
  assert.equal(wk.demandSurge.adjustmentPercent, 80);
  assert.equal(fe.demandSurge.adjustmentPercent, 85);
  assert.equal(fw.demandSurge.adjustmentPercent, 95);

  // 6. Publish a 2nd version, then Rollback to `newVersion` and verify restoration
  const pubCfg2: CentralFareConfig = structuredClone(publishCfg);
  pubCfg2.vehicleRates = pubCfg2.vehicleRates.map((v) =>
    v.categoryKey === 'sedan' ? { ...v, perKmRate: 22, extraKmRate: 22 } : v,
  );
  const pub2Body = JSON.stringify({
    action: 'approve_publish',
    actorEmail: 'owner@urgenttaxis.in',
    reason: 'Temporary bump to 22',
    config: pubCfg2,
  });
  await internalPost(
    new NextRequest('http://127.0.0.1:3103/api/internal/fare-config', {
      method: 'POST',
      headers: signHeaders(pub2Body),
      body: pub2Body,
    }),
  );

  const rbBody = JSON.stringify({
    action: 'rollback',
    actorEmail: 'owner@urgenttaxis.in',
    targetVersion: newVersion,
    reason: 'Rollback integration test',
  });
  const rbRes = await internalPost(
    new NextRequest('http://127.0.0.1:3103/api/internal/fare-config', {
      method: 'POST',
      headers: signHeaders(rbBody),
      body: rbBody,
    }),
  );
  assert.equal(rbRes.status, 200);
  const calcAfterRb = await (
    await publicCalculateFarePost(
      new NextRequest('http://127.0.0.1:3103/api/public/calculate-fare', {
        method: 'POST',
        body: JSON.stringify(calcReqBody),
      }),
    )
  ).json();
  assert.equal(calcAfterRb.fare.customerPayable, calcPublished.fare.customerPayable, 'Rollback must restore exact prior fare');

  // Verify Airport Transfer through /api/public/calculate-fare matches Main Admin Simulator
  const airReqBody = {
    serviceType: 'airport_transfer',
    categoryId: 'sedan',
    origin: 'Ghaziabad',
    destination: 'Delhi IGI Airport (T1, T2, T3)',
    pickupAddress: 'Ghaziabad',
    dropAddress: 'Delhi IGI Airport (T1, T2, T3)',
    pickupDateTime: '2026-12-16T10:00:00+05:30',
  };
  const airCalc = await (
    await publicCalculateFarePost(
      new NextRequest('http://127.0.0.1:3103/api/public/calculate-fare', {
        method: 'POST',
        body: JSON.stringify(airReqBody),
      }),
    )
  ).json();
  assert.equal(airCalc.success, true);
  const airSimBody = JSON.stringify({
    action: 'simulate',
    actorEmail: 'owner@urgenttaxis.in',
    simulation: {
      serviceType: 'airport_transfer',
      categoryId: 'sedan',
      pickupLocation: 'Ghaziabad',
      dropLocation: 'Delhi IGI Airport (T1, T2, T3)',
      pickupDateTime: '2026-12-16T10:00:00+05:30',
    },
  });
  const airSim = await (
    await internalPost(
      new NextRequest('http://127.0.0.1:3103/api/internal/fare-config', {
        method: 'POST',
        headers: signHeaders(airSimBody),
        body: airSimBody,
      }),
    )
  ).json();
  assert.equal(airCalc.fare.customerPayable, airSim.simulationResult.finalFare);
  assert.equal(airCalc.fare.configVersion, airSim.simulationResult.configVersion);

  // Verify INTENDED_DRAFT_FARE_CONFIG (+60/+80/+85/+95) is draft-only
  assert.equal(INTENDED_DRAFT_FARE_CONFIG.status, 'draft');
  assert.deepEqual(INTENDED_DRAFT_FARE_CONFIG.standardMatrix, {
    normal: 60,
    weekend: 80,
    festival: 85,
    festivalWeekend: 95,
  });

  // 7. Verify Fail-Closed when ALLOW_MEMORY_FARE_FALLBACK is not true and DB is unavailable
  delete process.env.ALLOW_MEMORY_FARE_FALLBACK;
  const failClosedRes = await publicCalculateFarePost(
    new NextRequest('http://127.0.0.1:3103/api/public/calculate-fare', {
      method: 'POST',
      body: JSON.stringify(calcReqBody),
    }),
  );
  assert.equal(failClosedRes.status, 503, 'Must fail closed with 503 when DB config is unavailable');

  console.log('ALL_ROUTE_INTEGRATION_TESTS_PASSED');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
