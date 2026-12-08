import { test, expect } from '@playwright/test';
import {
  findVerifiedMasterRoute,
  getVerifiedRouteCorridorFare,
  resolveCanonicalPlace,
} from '../lib/pricing/routes';
import { resolveAccurateRoute } from '../lib/distance-resolver';
import { resolveOneWayFare } from '../lib/pricing';
import { calculateMasterOneWayFare, MasterFareInput } from '../lib/pricing/engine';
import { PricingOneWay } from '../types/database';

test.describe('Phase 3A.13: Master Route Disambiguation & Fallback Verification', () => {

  // 1. Srinagar Garhwal, Uttarakhand
  test('Delhi Airport -> Srinagar Garhwal, Uttarakhand: Disambiguates to Garhwal and uses dynamic route', () => {
    const origin = 'Delhi Airport';
    const destination = 'Srinagar Garhwal, Uttarakhand';

    // 1. Assert resolved canonical identity
    const resolvedOrigin = resolveCanonicalPlace(origin);
    const resolvedDest = resolveCanonicalPlace(destination);
    expect(resolvedOrigin).toBe('Delhi Airport');
    expect(resolvedDest).toBe('Srinagar Garhwal');

    // 2. Assert selected master route ID (must be null, NOT Srinagar J&K master-route-287)
    const masterRoute = findVerifiedMasterRoute(undefined, origin, destination);
    expect(masterRoute).toBeNull();

    // 3. Assert dynamic distance fallback is used
    const accurate = resolveAccurateRoute(origin, destination);
    expect(accurate.isHillRoute).toBe(true);
    expect(accurate.distanceKm).toBeGreaterThan(300);
    expect(accurate.distanceKm).toBeLessThan(420); // ~357 km

    // 4. Assert correct distance source: dynamic route, NOT the 870 km Kashmir corridor
    expect(accurate.distanceKm).not.toBe(870);

    // 5. Assert no incorrect similarly named master route is selected
    expect(masterRoute?.id).toBeUndefined();

    // 6. Assert frontend / backend fare consistency
    const clientQuote = resolveOneWayFare(origin, destination, accurate.distanceKm);
    expect(clientQuote).not.toBeNull();
    const clientSedanFare = clientQuote!.sedanFare; // 357 * 14 = 4998

    // Authoritative server calculation under standard outstation fallback rule
    const serverRule: PricingOneWay = {
      id: 'standard-ow-sedan',
      route_id: '',
      category_id: 'sedan',
      base_fare: Math.round(accurate.distanceKm * 14),
      included_km: accurate.distanceKm,
      extra_km_rate: 12,
      driver_allowance: 0,
      default_included_charges: ['Fuel', 'Driver Allowance'],
      default_excluded_charges: ['Toll Tax', 'State Tax', 'Parking'],
      is_active: true,
      created_at: new Date().toISOString(),
    };
    const serverInput: MasterFareInput = {
      serviceType: 'one_way',
      categoryId: 'sedan',
      actualDistanceKm: accurate.distanceKm,
    };
    const serverResult = calculateMasterOneWayFare(serverInput, serverRule, []);
    expect(serverResult.customerPayable).toBe(clientSedanFare);
    expect(Math.abs(clientSedanFare - serverResult.customerPayable)).toBe(0); // Zero divergence, passes Pricing Guard
  });

  // 2. Srinagar, Jammu & Kashmir
  test('Delhi Airport -> Srinagar, Jammu & Kashmir: Resolves to Srinagar before Jammu token', () => {
    const origin = 'Delhi Airport';
    const destination = 'Srinagar, Jammu & Kashmir';

    // 1. Assert resolved canonical identity
    const resolvedOrigin = resolveCanonicalPlace(origin);
    const resolvedDest = resolveCanonicalPlace(destination);
    expect(resolvedOrigin).toBe('Delhi Airport');
    expect(resolvedDest).toBe('Srinagar'); // Srinagar resolved, NOT Jammu

    // 2. Assert selected master route ID
    const masterRoute = findVerifiedMasterRoute(undefined, origin, destination);
    expect(masterRoute).not.toBeNull();
    expect(masterRoute!.id).toBe('master-route-287'); // Delhi Airport -> Srinagar (J&K)

    // 3. Assert master route details
    expect(masterRoute!.destName).toBe('Srinagar');
    expect(masterRoute!.estimated_distance_km).toBe(870);
    expect(masterRoute!.sedanFare).toBe(12180);

    // 4. Assert no incorrect similarly named master route is selected (must NOT be Jammu master-route-285)
    expect(masterRoute!.id).not.toBe('master-route-285');

    // 5. Corridor fare calculation check
    const corridorFare = getVerifiedRouteCorridorFare(masterRoute!, 'sedan');
    expect(corridorFare.isVerified).toBe(true);
    expect(corridorFare.fare).toBe(12180);
  });

  // 3. Jammu, Jammu & Kashmir
  test('Delhi Airport -> Jammu, Jammu & Kashmir: Resolves to Jammu master corridor', () => {
    const origin = 'Delhi Airport';
    const destination = 'Jammu, Jammu & Kashmir';

    // 1. Assert resolved canonical identity
    const resolvedOrigin = resolveCanonicalPlace(origin);
    const resolvedDest = resolveCanonicalPlace(destination);
    expect(resolvedOrigin).toBe('Delhi Airport');
    expect(resolvedDest).toBe('Jammu');

    // 2. Assert selected master route ID
    const masterRoute = findVerifiedMasterRoute(undefined, origin, destination);
    expect(masterRoute).not.toBeNull();
    expect(masterRoute!.id).toBe('master-route-285'); // Delhi Airport -> Jammu

    // 3. Assert master route details
    expect(masterRoute!.destName).toBe('Jammu');
    expect(masterRoute!.estimated_distance_km).toBe(620);
    expect(masterRoute!.sedanFare).toBe(8680);

    // 4. Assert no incorrect similarly named master route is selected (must NOT be Srinagar master-route-287)
    expect(masterRoute!.id).not.toBe('master-route-287');
  });

  // 4. Dwarka, Gujarat
  test('Delhi Airport -> Dwarka, Gujarat: Disambiguates to Gujarat and bypasses Delhi local master route', () => {
    const origin = 'Delhi Airport';
    const destination = 'Dwarka, Gujarat';

    // 1. Assert resolved canonical identity
    const resolvedOrigin = resolveCanonicalPlace(origin);
    const resolvedDest = resolveCanonicalPlace(destination);
    expect(resolvedOrigin).toBe('Delhi Airport');
    expect(resolvedDest).toBe('Dwarka Gujarat');

    // 2. Assert selected master route ID (must be null, NOT master-route-170 Delhi local 20 km)
    const masterRoute = findVerifiedMasterRoute(undefined, origin, destination);
    expect(masterRoute).toBeNull();

    // 3. Assert dynamic distance fallback is used
    const accurate = resolveAccurateRoute(origin, destination);
    expect(accurate.distanceKm).toBeGreaterThan(1200); // ~1300 km dynamic distance

    // 4. Assert correct distance source: dynamic route, NOT 20 km local
    expect(accurate.distanceKm).not.toBe(20);

    // 5. Assert no incorrect similarly named master route is selected
    expect(masterRoute?.id).toBeUndefined();
  });

  // 5. Dwarka, Delhi
  test('Delhi Airport -> Dwarka, Delhi: Resolves to Delhi local master route', () => {
    const origin = 'Delhi Airport';
    const destination = 'Dwarka, Delhi';

    // 1. Assert resolved canonical identity
    const resolvedOrigin = resolveCanonicalPlace(origin);
    const resolvedDest = resolveCanonicalPlace(destination);
    expect(resolvedOrigin).toBe('Delhi Airport');
    expect(resolvedDest).toBe('Delhi');

    // 2. Assert selected master route ID
    const masterRoute = findVerifiedMasterRoute(undefined, origin, destination);
    expect(masterRoute).not.toBeNull();
    expect(masterRoute!.id).toBe('master-route-170'); // Delhi Airport -> Delhi (20 km)
    expect(masterRoute!.estimated_distance_km).toBe(20);
    expect(masterRoute!.sedanFare).toBe(1200);
  });

  // 6. Delhi NCR -> Vaishali, Bihar
  test('Delhi NCR -> Vaishali, Bihar: Disambiguates to Bihar and bypasses Ghaziabad master route', () => {
    const origin = 'Delhi NCR';
    const destination = 'Vaishali, Bihar';

    // 1. Assert resolved canonical identity
    const resolvedOrigin = resolveCanonicalPlace(origin);
    const resolvedDest = resolveCanonicalPlace(destination);
    expect(resolvedOrigin).toBe('Delhi');
    expect(resolvedDest).toBe('Vaishali Bihar');

    // 2. Assert selected master route ID (must be null, NOT Ghaziabad)
    const masterRoute = findVerifiedMasterRoute(undefined, origin, destination);
    expect(masterRoute).toBeNull();

    // 3. Assert dynamic distance fallback is used
    const accurate = resolveAccurateRoute(origin, destination);
    expect(accurate.distanceKm).toBeGreaterThan(950); // ~1050 km dynamic distance

    // 4. Assert correct distance source: dynamic route, NOT 46 km local Ghaziabad
    expect(accurate.distanceKm).not.toBe(46);

    // 5. Assert no incorrect similarly named master route is selected
    expect(masterRoute?.id).toBeUndefined();
  });

  // 7. Delhi Airport -> Vaishali, Ghaziabad
  test('Delhi Airport -> Vaishali, Ghaziabad: Resolves to Ghaziabad master route', () => {
    const origin = 'Delhi Airport';
    const destination = 'Vaishali, Ghaziabad';

    // 1. Assert resolved canonical identity
    const resolvedOrigin = resolveCanonicalPlace(origin);
    const resolvedDest = resolveCanonicalPlace(destination);
    expect(resolvedOrigin).toBe('Delhi Airport');
    expect(resolvedDest).toBe('Ghaziabad');

    // 2. Assert selected master route ID
    const masterRoute = findVerifiedMasterRoute(undefined, origin, destination);
    expect(masterRoute).not.toBeNull();
    expect(masterRoute!.id).toBe('master-route-178'); // Delhi Airport -> Ghaziabad (46 km)
    expect(masterRoute!.estimated_distance_km).toBe(46);
    expect(masterRoute!.sedanFare).toBe(1200);
  });

  // 8. Bare Legacy Alias: srinagar
  test('Bare legacy alias "srinagar" defaults to Srinagar J&K', () => {
    const resolved = resolveCanonicalPlace('srinagar');
    expect(resolved).toBe('Srinagar');

    const masterRoute = findVerifiedMasterRoute(undefined, 'Delhi Airport', 'srinagar');
    expect(masterRoute).not.toBeNull();
    expect(masterRoute!.id).toBe('master-route-287');
  });

  // 9. Bare Legacy Alias: vaishali
  test('Bare legacy alias "vaishali" defaults to Vaishali Ghaziabad (UP)', () => {
    const resolved = resolveCanonicalPlace('vaishali');
    expect(resolved).toBe('Ghaziabad');

    const masterRoute = findVerifiedMasterRoute(undefined, 'Delhi Airport', 'vaishali');
    expect(masterRoute).not.toBeNull();
    expect(masterRoute!.id).toBe('master-route-178');
  });

  // 10. Bare Legacy Alias: dwarka
  test('Bare legacy alias "dwarka" defaults to Dwarka Delhi', () => {
    const resolved = resolveCanonicalPlace('dwarka');
    expect(resolved).toBe('Delhi');

    const masterRoute = findVerifiedMasterRoute(undefined, 'Delhi Airport', 'dwarka');
    expect(masterRoute).not.toBeNull();
    expect(masterRoute!.id).toBe('master-route-170');
  });

  // 11. Explicit Canonical IDs
  test('Explicit canonical IDs resolve correctly and maintain disambiguation', () => {
    expect(resolveCanonicalPlace('srinagar-garhwal')).toBe('Srinagar Garhwal');
    expect(resolveCanonicalPlace('srinagar-jammu-kashmir')).toBe('Srinagar');
    expect(resolveCanonicalPlace('dwarka-delhi')).toBe('Delhi');
    expect(resolveCanonicalPlace('dwarka-gujarat')).toBe('Dwarka Gujarat');
    expect(resolveCanonicalPlace('vaishali-ghaziabad')).toBe('Ghaziabad');
    expect(resolveCanonicalPlace('vaishali-bihar')).toBe('Vaishali Bihar');
  });

});
