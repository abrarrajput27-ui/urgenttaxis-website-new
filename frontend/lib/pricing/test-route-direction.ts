import assert from 'node:assert/strict';
import { resolveOneWayFare } from '../pricing';
import { resolveAccurateRoute } from '../distance-resolver';
import masterRoutesData from '../data/processed-master-routes.json';

// 1. All 8 flagged directional pairs: exact-direction lookup + separated verification status
const directionalCases: Array<{
  origin: string;
  dest: string;
  expectedKm: number;
  expectedSlug: string;
  expectedStatus: 'VERIFIED' | 'CORRECTION_REQUIRED';
  expectedVerifiedKm: number;
}> = [
  { origin: 'Meerut', dest: 'Agra', expectedKm: 225, expectedSlug: 'meerut-to-agra-taxi', expectedStatus: 'VERIFIED', expectedVerifiedKm: 227.4 },
  { origin: 'Agra', dest: 'Meerut', expectedKm: 155, expectedSlug: 'agra-to-meerut-taxi', expectedStatus: 'CORRECTION_REQUIRED', expectedVerifiedKm: 225.4 },
  { origin: 'Meerut', dest: 'Bareilly', expectedKm: 215, expectedSlug: 'meerut-to-bareilly-taxi', expectedStatus: 'VERIFIED', expectedVerifiedKm: 235.2 },
  { origin: 'Bareilly', dest: 'Meerut', expectedKm: 160, expectedSlug: 'bareilly-to-meerut-taxi', expectedStatus: 'CORRECTION_REQUIRED', expectedVerifiedKm: 234.2 },
  { origin: 'Meerut', dest: 'Mathura', expectedKm: 170, expectedSlug: 'meerut-to-mathura-taxi', expectedStatus: 'CORRECTION_REQUIRED', expectedVerifiedKm: 207.0 },
  { origin: 'Mathura', dest: 'Meerut', expectedKm: 130, expectedSlug: 'mathura-to-meerut-taxi', expectedStatus: 'CORRECTION_REQUIRED', expectedVerifiedKm: 208.3 },
  { origin: 'Noida', dest: 'Vrindavan', expectedKm: 135, expectedSlug: 'noida-to-vrindavan-taxi', expectedStatus: 'VERIFIED', expectedVerifiedKm: 134.9 },
  { origin: 'Vrindavan', dest: 'Noida', expectedKm: 160, expectedSlug: 'vrindavan-to-noida-taxi', expectedStatus: 'CORRECTION_REQUIRED', expectedVerifiedKm: 135.4 },
];

for (const tc of directionalCases) {
  const quote = resolveOneWayFare(tc.origin, tc.dest);
  assert.ok(quote, `Expected quote for ${tc.origin} -> ${tc.dest}`);
  assert.equal(quote.slug, tc.expectedSlug);
  assert.equal(quote.distanceKm, tc.expectedKm);
  assert.equal(quote.isExactDirection, true);
  assert.equal(quote.routeVerificationStatus, tc.expectedStatus);
  assert.equal(quote.verifiedDistanceKm, tc.expectedVerifiedKm);
  assert.equal(quote.distanceSource, 'OSRM Driving v1 (router.project-osrm.org)');
  assert.equal(quote.distanceVerifiedAt, '2026-12-09');

  const isVerified = tc.expectedStatus === 'VERIFIED';
  assert.equal(quote.isRoadDistanceVerified, isVerified);
  assert.equal(quote.isFixed, isVerified);
  assert.equal(quote.requiresWhatsAppQuote, !isVerified);

  // Booking / distance resolver parity with processed-master-routes.json
  const accurate = resolveAccurateRoute(tc.origin, tc.dest);
  assert.equal(accurate.distanceKm, tc.expectedKm);
  const master = (masterRoutesData as Array<any>).find((r) => r.slug === tc.expectedSlug);
  assert.ok(master);
  assert.equal(quote.distanceKm, master.estimated_distance_km);
}

// 2. Correction-required route behavior (Alwar -> Sariska: master 35 km vs OSRM 67 km; must NOT be fixed fare)
const correctionCandidate = resolveOneWayFare('Alwar', 'Sariska');
assert.ok(correctionCandidate);
assert.equal(correctionCandidate.isExactDirection, true);
assert.equal(correctionCandidate.isRoadDistanceVerified, false);
assert.equal(correctionCandidate.routeVerificationStatus, 'CORRECTION_REQUIRED');
assert.equal(correctionCandidate.isFixed, false, 'Correction-required route must not be treated as verified fixed fare');
assert.equal(correctionCandidate.requiresWhatsAppQuote, true);

// 2b. Verified popular corridor (Delhi -> Haldwani: master 280 km vs OSRM 277.5 km)
const delhiHaldwani = resolveOneWayFare('Delhi', 'Haldwani');
assert.ok(delhiHaldwani);
assert.equal(delhiHaldwani.isExactDirection, true);
assert.equal(delhiHaldwani.isRoadDistanceVerified, true);
assert.equal(delhiHaldwani.routeVerificationStatus, 'VERIFIED');
assert.equal(delhiHaldwani.isFixed, true);
assert.equal(delhiHaldwani.requiresWhatsAppQuote, false);

// 3. Reverse-only route (gurugram-to-nainital-taxi exists, nainital-to-gurugram-taxi does NOT)
const reverseOnly = resolveOneWayFare('Nainital', 'Gurugram');
assert.ok(reverseOnly);
assert.equal(reverseOnly.isExactDirection, false);
assert.equal(reverseOnly.isRoadDistanceVerified, false);
assert.equal(reverseOnly.routeVerificationStatus, 'UNRESOLVED');
assert.equal(reverseOnly.isFixed, false);
assert.equal(reverseOnly.requiresWhatsAppQuote, true);

// 4. Missing / unmapped route
const missing = resolveOneWayFare('Sonipat', 'Almora');
assert.ok(missing);
assert.equal(missing.isExactDirection, false);
assert.equal(missing.isRoadDistanceVerified, false);
assert.equal(missing.routeVerificationStatus, 'UNRESOLVED');
assert.equal(missing.isFixed, false);
assert.equal(missing.requiresWhatsAppQuote, true);

// 5. Noida vs Noida International Airport to Vrindavan collision test
const noidaToVrindavan = resolveAccurateRoute('Noida', 'Vrindavan');
const airportToVrindavan = resolveAccurateRoute('Noida International Airport', 'Vrindavan');
assert.equal(noidaToVrindavan.distanceKm, 135);
assert.equal(airportToVrindavan.distanceKm, 80);

console.log('ALL VERIFIED DISTANCE GATE & DIRECTIONAL REGRESSION TESTS PASSED');
