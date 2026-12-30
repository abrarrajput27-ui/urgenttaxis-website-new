import assert from 'node:assert/strict';
import {
  evaluateDemandSurge,
  calculateTaxAndPaymentBreakdown,
  computeAuthoritativeCentralFare,
  computeRoundTripCentralFare,
  DEFAULT_CENTRAL_FARE_CONFIG,
} from './demand-surge';
import {
  approveAndPublishCentralFareConfig,
  getActiveCentralFareConfig,
  saveDraftCentralFareConfig,
} from './config-store';

// 1. Standard routes: 0% when standardApproved = false; +30/+40/+85/+95 when approved (default)
const stdUnapproved = evaluateDemandSurge({
  baseFare: 1000,
  pickupLocation: 'Delhi',
  dropLocation: 'Agra',
  pickupDateTime: '2026-11-10T10:00:00+05:30', // Tuesday
  config: { ...DEFAULT_CENTRAL_FARE_CONFIG, standardApproved: false },
});
assert.equal(stdUnapproved.adjustmentPercent, 0);
assert.equal(stdUnapproved.regularFare, 1000);

const approvedStdCfg = { ...DEFAULT_CENTRAL_FARE_CONFIG, standardApproved: true };
const stdNormal = evaluateDemandSurge({
  baseFare: 1000,
  pickupLocation: 'Delhi',
  dropLocation: 'Agra',
  pickupDateTime: '2026-11-10T10:00:00+05:30', // Tuesday
  config: approvedStdCfg,
});
assert.equal(stdNormal.adjustmentPercent, 30);
assert.equal(stdNormal.regularFare, 1300);

const stdWeekendOut = evaluateDemandSurge({
  baseFare: 1000,
  pickupLocation: 'Delhi',
  dropLocation: 'Agra',
  pickupDateTime: '2026-11-12T10:00:00+05:30', // Thursday NCR outbound
  config: approvedStdCfg,
});
assert.equal(stdWeekendOut.adjustmentPercent, 40);
assert.equal(stdWeekendOut.regularFare, 1400);

const stdWeekendRet = evaluateDemandSurge({
  baseFare: 1000,
  pickupLocation: 'Agra',
  dropLocation: 'Noida',
  pickupDateTime: '2026-11-15T10:00:00+05:30', // Sunday NCR return
  config: approvedStdCfg,
});
assert.equal(stdWeekendRet.adjustmentPercent, 40);

const stdFest = evaluateDemandSurge({
  baseFare: 1000,
  pickupLocation: 'Delhi',
  dropLocation: 'Jaipur',
  pickupDateTime: '2026-12-22T10:00:00+05:30', // Tuesday in Dec 20-Jan 5
  config: approvedStdCfg,
});
assert.equal(stdFest.adjustmentPercent, 85);

const stdFestWknd = evaluateDemandSurge({
  baseFare: 1000,
  pickupLocation: 'Delhi',
  dropLocation: 'Jaipur',
  pickupDateTime: '2026-12-25T10:00:00+05:30', // Friday in Dec 20-Jan 5
  config: approvedStdCfg,
});
assert.equal(stdFestWknd.adjustmentPercent, 95);

// 2. Low-demand routes (BOTH directions)
for (const [p, d] of [
  ['Delhi', 'Munsiyari'],
  ['Munsiyari', 'Delhi'],
  ['Ghaziabad', 'Chakrata'],
  ['Chakrata', 'Ghaziabad'],
  ['Noida', 'Chaukori'],
  ['Chaukori', 'Noida'],
]) {
  const ldNorm = evaluateDemandSurge({
    baseFare: 1000,
    pickupLocation: p,
    dropLocation: d,
    pickupDateTime: '2026-11-10T10:00:00+05:30', // Tuesday
  });
  assert.equal(ldNorm.demandCategory, 'LOW_DEMAND');
  assert.equal(ldNorm.adjustmentPercent, 30);

  const ldFest = evaluateDemandSurge({
    baseFare: 1000,
    pickupLocation: p,
    dropLocation: d,
    pickupDateTime: '2026-12-22T10:00:00+05:30', // Tuesday Dec 22
  });
  assert.equal(ldFest.adjustmentPercent, 85);
}

// Low-demand weekend & festival+weekend
const ldWknd = evaluateDemandSurge({
  baseFare: 1000,
  pickupLocation: 'Delhi',
  dropLocation: 'Munsiyari',
  pickupDateTime: '2026-11-13T10:00:00+05:30', // Friday
});
assert.equal(ldWknd.adjustmentPercent, 40);

const ldFestWknd = evaluateDemandSurge({
  baseFare: 1000,
  pickupLocation: 'Delhi',
  dropLocation: 'Munsiyari',
  pickupDateTime: '2026-12-25T10:00:00+05:30', // Friday Dec 25
});
assert.equal(ldFestWknd.adjustmentPercent, 95);

// 2b. Asia/Kolkata timezone boundary & cross-category round-trip surge
const istMidnightCrossover = evaluateDemandSurge({
  baseFare: 1000,
  pickupLocation: 'Delhi',
  dropLocation: 'Munsiyari',
  pickupDateTime: '2026-12-24T19:00:00Z', // 2026-12-25 00:30 IST (Friday Festival+Weekend)
});
assert.equal(istMidnightCrossover.travelDateIST, '2026-12-25');
assert.equal(istMidnightCrossover.adjustmentPercent, 95);

const crossRoundTrip = computeRoundTripCentralFare({
  outboundBaseFare: 1000,
  returnBaseFare: 1000,
  pickupLocation: 'Delhi',
  dropLocation: 'Munsiyari',
  outboundDateTime: '2026-11-10T10:00:00+05:30', // Normal Tuesday -> +30% (1300)
  returnDateTime: '2026-12-27T10:00:00+05:30',   // Festival+Weekend Sunday return -> +95% (1950)
});
assert.equal(crossRoundTrip.outboundSurge.adjustmentPercent, 30);
assert.equal(crossRoundTrip.returnSurge.adjustmentPercent, 95);
assert.equal(crossRoundTrip.taxBreakdown.regularFare, 3250);
assert.equal(crossRoundTrip.taxBreakdown.gstAmount, 163); // 5% GST
assert.equal(crossRoundTrip.customerPayable, 3413);
assert.equal(crossRoundTrip.tokenAmount, 1024); // 30% advance
assert.equal(crossRoundTrip.balanceAmount, 2389); // 70% balance

// 3. Seasonal boundaries (Dec 19, Dec 20, Jan 5, Jan 6)
assert.equal(
  evaluateDemandSurge({ baseFare: 1000, pickupLocation: 'Delhi', dropLocation: 'Agra', pickupDateTime: '2026-12-19T10:00:00+05:30' }).isFestivalEligible,
  false,
);
assert.equal(
  evaluateDemandSurge({ baseFare: 1000, pickupLocation: 'Delhi', dropLocation: 'Agra', pickupDateTime: '2026-12-20T10:00:00+05:30' }).isFestivalEligible,
  true,
);
assert.equal(
  evaluateDemandSurge({ baseFare: 1000, pickupLocation: 'Delhi', dropLocation: 'Agra', pickupDateTime: '2027-01-05T10:00:00+05:30' }).isFestivalEligible,
  true,
);
assert.equal(
  evaluateDemandSurge({ baseFare: 1000, pickupLocation: 'Delhi', dropLocation: 'Agra', pickupDateTime: '2027-01-06T10:00:00+05:30' }).isFestivalEligible,
  false,
);

// 4. Approved Tax & Payment example
const tax = calculateTaxAndPaymentBreakdown({
  regularFare: 6499,
  discountAmount: 499,
  gstPercent: 5,
  advancePercent: 30,
});
assert.equal(tax.discountedBaseFare, 6000);
assert.equal(tax.gstAmount, 300);
assert.equal(tax.finalPayable, 6300);
assert.equal(tax.advancePayable, 1890);
assert.equal(tax.balancePayable, 4410);

// 5. Draft isolation + Config store publish parity + computeAuthoritativeCentralFare parity
const draftCfg = structuredClone(DEFAULT_CENTRAL_FARE_CONFIG);
draftCfg.taxAndPayment.gstPercent = 12;
saveDraftCentralFareConfig(draftCfg, 'admin@urgenttaxis.in', 'Draft test');
assert.equal(getActiveCentralFareConfig().taxAndPayment.gstPercent, 5); // Draft must NOT alter active

const nextCfg = structuredClone(DEFAULT_CENTRAL_FARE_CONFIG);
nextCfg.standardApproved = true;
nextCfg.standardMatrix.normal = 18;
approveAndPublishCentralFareConfig(nextCfg, 'super@urgenttaxis.in', 'Test publish');
assert.equal(getActiveCentralFareConfig().standardMatrix.normal, 18);

const authFareCalc = computeAuthoritativeCentralFare({
  baseVehicleFare: 5000,
  addOnTotal: 500,
  pickupLocation: 'Delhi',
  dropLocation: 'Munsiyari',
  pickupDateTime: '2026-12-25T10:00:00+05:30',
  config: getActiveCentralFareConfig(),
});
const authFareBook = computeAuthoritativeCentralFare({
  baseVehicleFare: 5000,
  addOnTotal: 500,
  pickupLocation: 'Delhi',
  dropLocation: 'Munsiyari',
  pickupDateTime: '2026-12-25T10:00:00+05:30',
  config: getActiveCentralFareConfig(),
});
assert.deepEqual(authFareCalc, authFareBook);
assert.equal(authFareCalc.demandSurge.adjustmentPercent, 95);
assert.equal(authFareCalc.taxBreakdown.regularFare, 5000 + 4750 + 500);
assert.equal(authFareCalc.customerPayable, authFareCalc.taxBreakdown.finalPayable);
assert.equal(authFareCalc.tokenAmount + authFareCalc.balanceAmount, authFareCalc.customerPayable);

console.log('ALL CENTRAL FARE ENGINE TESTS PASSED');
