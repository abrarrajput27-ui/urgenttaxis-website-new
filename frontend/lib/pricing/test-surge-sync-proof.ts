import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { NextRequest } from 'next/server';
import { POST as internalPost } from '../../app/api/internal/fare-config/route';
import { GET as publicFareConfigGet } from '../../app/api/public/fare-config/route';
import { POST as publicCalculateFarePost } from '../../app/api/public/calculate-fare/route';
import { DEFAULT_CENTRAL_FARE_CONFIG, CentralFareConfig } from './demand-surge';

function sign(rawBody: string) {
  const secret = process.env.WACRM_SSO_SECRET!;
  const ts = String(Date.now());
  const sig = createHmac('sha256', secret).update(`${ts}.${rawBody}`).digest('hex');
  return { 'x-wacrm-timestamp': ts, 'x-wacrm-signature': sig, 'content-type': 'application/json' };
}

async function run() {
  process.env.NEXT_PUBLIC_SUPABASE_URL = '';
  process.env.SUPABASE_URL = '';
  process.env.SUPABASE_SERVICE_ROLE_KEY = '';
  process.env.ALLOW_MEMORY_FARE_FALLBACK = 'true';
  process.env.WACRM_SSO_SECRET = 'proof-hmac-secret-32-chars-minimum';

  const calcNormal = {
    serviceType: 'one_way',
    categoryId: 'sedan',
    origin: 'Delhi NCR',
    destination: 'Jaipur',
    pickupDateTime: '2026-12-16T10:00:00+05:30', // Wednesday (Normal)
  };
  const calcWeekend = { ...calcNormal, pickupDateTime: '2026-12-19T10:00:00+05:30' }; // Saturday
  const calcFestWeekend = { ...calcNormal, pickupDateTime: '2026-12-26T10:00:00+05:30' }; // Dec 26 Sat

  // BEFORE: Baseline (+30% Normal)
  const beforePub = await (await publicFareConfigGet()).json();
  const beforeCalc = await (
    await publicCalculateFarePost(
      new NextRequest('http://127.0.0.1:3103/api/public/calculate-fare', {
        method: 'POST',
        body: JSON.stringify(calcNormal),
      }),
    )
  ).json();

  console.log('BEFORE_BASELINE', {
    version: beforePub.activeConfig.version,
    normalPercent: beforeCalc.fare.demandSurge.adjustmentPercent,
    surgeAmount: beforeCalc.fare.demandSurge.surgeAmount,
    finalFare: beforeCalc.fare.customerPayable,
  });

  // Step 1: Change standardMatrix.normal 30 -> 45, standardMatrix.weekend 40 -> 55 (leave dayRules untouched at 30/40!)
  const nextCfg: CentralFareConfig = structuredClone(DEFAULT_CENTRAL_FARE_CONFIG);
  nextCfg.standardMatrix = { normal: 45, weekend: 55, festival: 85, festivalWeekend: 95 };

  // Save Draft first -> must NOT affect live calculator
  const draftBody = JSON.stringify({
    action: 'save_draft',
    actorEmail: 'owner@urgenttaxis.in',
    reason: 'Draft test +45% normal',
    config: nextCfg,
  });
  const draftRes = await (
    await internalPost(
      new NextRequest('http://127.0.0.1:3103/api/internal/fare-config', {
        method: 'POST',
        headers: sign(draftBody),
        body: draftBody,
      }),
    )
  ).json();
  assert.equal(draftRes.ok, true);

  const afterDraftCalc = await (
    await publicCalculateFarePost(
      new NextRequest('http://127.0.0.1:3103/api/public/calculate-fare', {
        method: 'POST',
        body: JSON.stringify(calcNormal),
      }),
    )
  ).json();
  assert.equal(afterDraftCalc.fare.demandSurge.adjustmentPercent, 30, 'Draft must NOT change live surge');
  assert.equal(afterDraftCalc.fare.customerPayable, beforeCalc.fare.customerPayable);

  // Step 2: Publish via WACRM -> Website internal endpoint
  const pubBody = JSON.stringify({
    action: 'approve_publish',
    actorEmail: 'owner@urgenttaxis.in',
    reason: 'Publish +45% normal / +55% weekend',
    config: nextCfg,
  });
  const pubRes = await (
    await internalPost(
      new NextRequest('http://127.0.0.1:3103/api/internal/fare-config', {
        method: 'POST',
        headers: sign(pubBody),
        body: pubBody,
      }),
    )
  ).json();
  assert.equal(pubRes.ok, true);

  const afterPub = await (await publicFareConfigGet()).json();
  const afterNormal = await (
    await publicCalculateFarePost(
      new NextRequest('http://127.0.0.1:3103/api/public/calculate-fare', {
        method: 'POST',
        body: JSON.stringify(calcNormal),
      }),
    )
  ).json();
  const afterWeekend = await (
    await publicCalculateFarePost(
      new NextRequest('http://127.0.0.1:3103/api/public/calculate-fare', {
        method: 'POST',
        body: JSON.stringify(calcWeekend),
      }),
    )
  ).json();
  const afterFestWeekend = await (
    await publicCalculateFarePost(
      new NextRequest('http://127.0.0.1:3103/api/public/calculate-fare', {
        method: 'POST',
        body: JSON.stringify(calcFestWeekend),
      }),
    )
  ).json();

  assert.equal(pubRes.activeConfig.standardMatrix.normal, 45);
  assert.equal(afterPub.activeConfig.standardMatrix.normal, 45);
  assert.equal(afterPub.activeConfig.version, pubRes.activeConfig.version);
  assert.equal(afterNormal.fare.configVersion, pubRes.activeConfig.version);
  assert.equal(afterNormal.fare.demandSurge.adjustmentPercent, 45);
  assert.equal(afterWeekend.fare.demandSurge.adjustmentPercent, 55);
  assert.equal(afterFestWeekend.fare.demandSurge.adjustmentPercent, 95);

  console.log('AFTER_PUBLISH', {
    wacrmPublishedVersion: pubRes.activeConfig.version,
    wacrmPublishedNormalRate: pubRes.activeConfig.standardMatrix.normal,
    websiteConfigVersion: afterPub.activeConfig.version,
    websiteConfigNormalRate: afterPub.activeConfig.standardMatrix.normal,
    calculatorNormalPercent: afterNormal.fare.demandSurge.adjustmentPercent,
    calculatorNormalFare: afterNormal.fare.customerPayable,
    calculatorWeekendPercent: afterWeekend.fare.demandSurge.adjustmentPercent,
    calculatorWeekendFare: afterWeekend.fare.customerPayable,
    calculatorFestWeekendPercent: afterFestWeekend.fare.demandSurge.adjustmentPercent,
    calculatorFestWeekendFare: afterFestWeekend.fare.customerPayable,
  });

  // Step 3: Verify publish failure returns HTTP 500 with clear error (never silent 200)
  delete process.env.ALLOW_MEMORY_FARE_FALLBACK;
  const failPub = await internalPost(
    new NextRequest('http://127.0.0.1:3103/api/internal/fare-config', {
      method: 'POST',
      headers: sign(pubBody),
      body: pubBody,
    }),
  );
  assert.equal(failPub.status, 500, 'Failed DB publish must return HTTP 500');
  const failJson = await failPub.json();
  assert.equal(failJson.ok, false);
  console.log('PUBLISH_FAILURE_GUARD', { status: failPub.status, error: failJson.error });
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
