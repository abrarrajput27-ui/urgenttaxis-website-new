import assert from 'node:assert/strict';
import { calculateAuthoritativeFare } from './master-fare-engine';
import {
  DEFAULT_CENTRAL_FARE_CONFIG,
  CentralFareConfig,
} from './demand-surge';
import { validateCentralFareConfig } from './config-store';

function runTests() {
  const cfg: CentralFareConfig = structuredClone(DEFAULT_CENTRAL_FARE_CONFIG);

  // 1. 20 Representative Routes across Delhi NCR, Uttarakhand, Rajasthan, Uttar Pradesh
  const routes: Array<[string, string, number]> = [
    // Delhi NCR
    ['Delhi NCR', 'Noida', 32],
    ['Delhi IGI Airport', 'Gurgaon', 24],
    ['Ghaziabad', 'Delhi IGI Airport', 42],
    ['Noida', 'Faridabad', 35],
    ['Delhi NCR', 'Greater Noida', 48],
    // Uttarakhand
    ['Delhi NCR', 'Haridwar', 220],
    ['Haridwar', 'Delhi NCR', 220],
    ['Delhi NCR', 'Rishikesh', 245],
    ['Delhi NCR', 'Dehradun', 255],
    ['Delhi NCR', 'Mussoorie', 290],
    ['Delhi NCR', 'Nainital', 310],
    ['Haldwani', 'Delhi NCR', 285],
    ['Delhi NCR', 'Munsiyari', 580], // Low-demand outbound
    ['Munsiyari', 'Delhi NCR', 580], // Low-demand return
    // Rajasthan
    ['Delhi NCR', 'Jaipur', 280],
    ['Jaipur', 'Delhi NCR', 280],
    ['Delhi NCR', 'Udaipur', 660],
    ['Delhi NCR', 'Jodhpur', 590],
    // Uttar Pradesh
    ['Delhi NCR', 'Agra', 235],
    ['Delhi NCR', 'Mathura', 185],
    ['Delhi NCR', 'Lucknow', 555],
  ];

  assert.ok(routes.length >= 20, 'Must test at least 20 representative routes');

  for (const [origin, destination, dist] of routes) {
    const first = calculateAuthoritativeFare({
      serviceType: 'one_way',
      categoryId: 'sedan',
      origin,
      destination,
      actualDistanceKm: dist,
      pickupDateTime: '2026-12-16T10:00:00+05:30', // Wednesday (Normal)
      centralConfig: cfg,
    });
    const second = calculateAuthoritativeFare({
      serviceType: 'one_way',
      categoryId: 'sedan',
      origin,
      destination,
      actualDistanceKm: dist,
      pickupDateTime: '2026-12-16T10:00:00+05:30',
      centralConfig: cfg,
    });
    assert.equal(first.ok, true, `Route ${origin} -> ${destination} failed: ${first.error}`);
    assert.equal(first.finalFare, second.finalFare, `Repeatability mismatch on ${origin} -> ${destination}`);
    assert.equal(first.tokenAmount + first.balanceAmount, first.finalFare, 'Advance + balance must equal finalFare');
    assert.equal(first.configVersion, cfg.version);
  }

  // 2. Normal, Weekend, Festival, Festival + Weekend (Non-stacking)
  const normal = calculateAuthoritativeFare({
    serviceType: 'one_way',
    categoryId: 'sedan',
    origin: 'Delhi NCR',
    destination: 'Jaipur',
    actualDistanceKm: 280,
    pickupDateTime: '2026-12-16T10:00:00+05:30', // Wed
    centralConfig: cfg,
  });
  const weekend = calculateAuthoritativeFare({
    serviceType: 'one_way',
    categoryId: 'sedan',
    origin: 'Delhi NCR',
    destination: 'Jaipur',
    actualDistanceKm: 280,
    pickupDateTime: '2026-12-19T10:00:00+05:30', // Sat (NCR Outbound Weekend)
    centralConfig: cfg,
  });
  const festival = calculateAuthoritativeFare({
    serviceType: 'one_way',
    categoryId: 'sedan',
    origin: 'Delhi NCR',
    destination: 'Jaipur',
    actualDistanceKm: 280,
    pickupDateTime: '2026-12-23T10:00:00+05:30', // Wed Dec 23 (Christmas season)
    centralConfig: cfg,
  });
  const festWeekend = calculateAuthoritativeFare({
    serviceType: 'one_way',
    categoryId: 'sedan',
    origin: 'Delhi NCR',
    destination: 'Jaipur',
    actualDistanceKm: 280,
    pickupDateTime: '2026-12-26T10:00:00+05:30', // Sat Dec 26 (Festival + Weekend)
    centralConfig: cfg,
  });

  assert.equal(normal.demandSurge.adjustmentPercent, 30);
  assert.equal(weekend.demandSurge.adjustmentPercent, 40);
  assert.equal(festival.demandSurge.adjustmentPercent, 85);
  assert.equal(festWeekend.demandSurge.adjustmentPercent, 95);

  // 3. Low-demand route outbound AND return
  const ldOut = calculateAuthoritativeFare({
    serviceType: 'one_way',
    categoryId: 'ertiga',
    origin: 'Delhi NCR',
    destination: 'Munsiyari',
    actualDistanceKm: 580,
    pickupDateTime: '2026-12-16T10:00:00+05:30',
    centralConfig: cfg,
  });
  const ldRet = calculateAuthoritativeFare({
    serviceType: 'one_way',
    categoryId: 'ertiga',
    origin: 'Munsiyari',
    destination: 'Delhi NCR',
    actualDistanceKm: 580,
    pickupDateTime: '2026-12-16T10:00:00+05:30',
    centralConfig: cfg,
  });
  assert.equal(ldOut.demandSurge.demandCategory, 'LOW_DEMAND');
  assert.equal(ldRet.demandSurge.demandCategory, 'LOW_DEMAND');

  // 4. All 5 service categories & Toll/State-Tax treatment
  const rt = calculateAuthoritativeFare({
    serviceType: 'round_trip',
    categoryId: 'innova',
    origin: 'Delhi NCR',
    destination: 'Agra',
    actualDistanceKm: 180,
    numberOfDays: 2,
    pickupDateTime: '2026-12-16T10:00:00+05:30',
    centralConfig: cfg,
  });
  assert.equal(rt.ok, true);
  assert.equal(rt.applicableBaseRate, 20);
  assert.equal(rt.calcResult.billableKm, 500); // 2 days * 250 km/day
  assert.equal(rt.tollAmount, 0);
  assert.ok(rt.excludedCharges.includes('Toll Tax'));

  for (const pkg of ['4h40km', '6h60km', '8h80km', '10h100km', '12h120km']) {
    const lr = calculateAuthoritativeFare({
      serviceType: 'local_rental',
      categoryId: 'hatchback',
      packageId: pkg,
      origin: 'Delhi NCR',
      destination: 'Delhi NCR',
      pickupDateTime: '2026-12-16T10:00:00+05:30',
      centralConfig: cfg,
    });
    assert.equal(lr.ok, true, `Local package ${pkg} failed`);
    assert.equal(lr.tollAmount, 0);
  }

  const air = calculateAuthoritativeFare({
    serviceType: 'airport_transfer',
    categoryId: 'innova_crysta',
    origin: 'Delhi IGI Airport',
    destination: 'Noida',
    actualDistanceKm: 35,
    pickupDateTime: '2026-12-16T10:00:00+05:30',
    centralConfig: cfg,
  });
  assert.equal(air.ok, true);
  assert.ok(air.includedCharges.includes('Toll Tax'));

  const rail = calculateAuthoritativeFare({
    serviceType: 'railway_transfer',
    categoryId: 'sedan',
    origin: 'New Delhi Railway Station',
    destination: 'Ghaziabad',
    actualDistanceKm: 25,
    pickupDateTime: '2026-12-16T10:00:00+05:30',
    centralConfig: cfg,
  });
  assert.equal(rail.ok, true);
  assert.ok(rail.includedCharges.includes('Toll Tax'));

  // 5. Missing distance / Invalid vehicle fail safely
  const badDist = calculateAuthoritativeFare({
    serviceType: 'one_way',
    categoryId: 'sedan',
    origin: '',
    destination: '',
    actualDistanceKm: 0,
    centralConfig: cfg,
  });
  assert.equal(badDist.ok, false);
  assert.equal(badDist.code, 'DISTANCE_REQUIRED');

  const badVehicle = calculateAuthoritativeFare({
    serviceType: 'one_way',
    categoryId: 'spaceship',
    origin: 'Delhi NCR',
    destination: 'Jaipur',
    actualDistanceKm: 280,
    centralConfig: cfg,
  });
  assert.equal(badVehicle.ok, false);
  assert.equal(badVehicle.code, 'INVALID_VEHICLE');

  // 6. Admin Override & Config Validation
  const overrideCfg: CentralFareConfig = {
    ...structuredClone(cfg),
    version: '2026.12.99',
    routeOverrides: [
      {
        id: 'ov-jaipur-10',
        pickupPattern: 'delhi',
        dropPattern: 'jaipur',
        direction: 'outbound',
        serviceType: 'one_way',
        categoryKey: 'sedan',
        overrideMode: 'discount_percent',
        value: 10,
        effectiveFrom: '2026-12-01',
        effectiveTo: '2026-12-31',
        active: true,
      },
    ],
  };
  const withOv = calculateAuthoritativeFare({
    serviceType: 'one_way',
    categoryId: 'sedan',
    origin: 'Delhi NCR',
    destination: 'Jaipur',
    actualDistanceKm: 280,
    pickupDateTime: '2026-12-16T10:00:00+05:30',
    centralConfig: overrideCfg,
  });
  assert.equal(withOv.applicablePricingRule.appliedOverrideId, 'ov-jaipur-10');
  assert.ok(withOv.finalFare < normal.finalFare, '10% override discount should lower finalFare');

  const valOk = validateCentralFareConfig(overrideCfg);
  assert.equal(valOk.valid, true);
  const valBad = validateCentralFareConfig({
    ...overrideCfg,
    vehicleRates: [{ ...overrideCfg.vehicleRates[0], perKmRate: -5 }],
  });
  assert.equal(valBad.valid, false);

  console.log(`ALL_CONSISTENCY_TESTS_PASSED routes=${routes.length} assertions=OK`);
}

runTests();
