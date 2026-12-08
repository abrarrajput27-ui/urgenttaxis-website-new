import { test, expect } from '@playwright/test';
import {
  findCoordinatesForAddress,
  resolveAccurateRoute,
} from '../lib/distance-resolver';
import {
  getLocationState,
  POPULAR_AUTOCOMPLETE_CITIES,
} from '../lib/location-authority';
import {
  getDestinationImage,
} from '../lib/destination-images';
import { resolveOneWayFare } from '../lib/pricing';

test.describe('Phase 3A.10 Location Identity Resolution & Disambiguation', () => {

  test.describe('1. Canonical Coordinate Precision', () => {
    test('vaishali-ghaziabad resolves to Ghaziabad, UP coordinates', () => {
      const coord = findCoordinatesForAddress('vaishali-ghaziabad');
      expect(coord).not.toBeNull();
      expect(coord!.lat).toBeCloseTo(28.6472, 4);
      expect(coord!.lng).toBeCloseTo(77.3397, 4);
      expect(coord!.isHill).toBeFalsy();
    });

    test('vaishali-bihar resolves to Bihar coordinates', () => {
      const coord = findCoordinatesForAddress('vaishali-bihar');
      expect(coord).not.toBeNull();
      expect(coord!.lat).toBeCloseTo(25.9868, 4);
      expect(coord!.lng).toBeCloseTo(85.1270, 4);
      expect(coord!.isHill).toBeFalsy();
    });

    test('srinagar-garhwal resolves to Garhwal, Uttarakhand coordinates with isHill: true', () => {
      const coord = findCoordinatesForAddress('srinagar-garhwal');
      expect(coord).not.toBeNull();
      expect(coord!.lat).toBeCloseTo(30.2220, 4);
      expect(coord!.lng).toBeCloseTo(78.7840, 4);
      expect(coord!.isHill).toBe(true);
    });

    test('srinagar-jammu-kashmir resolves to J&K coordinates with isHill: true', () => {
      const coord = findCoordinatesForAddress('srinagar-jammu-kashmir');
      expect(coord).not.toBeNull();
      expect(coord!.lat).toBeCloseTo(34.0837, 4);
      expect(coord!.lng).toBeCloseTo(74.7973, 4);
      expect(coord!.isHill).toBe(true);
    });

    test('dwarka-delhi resolves to Delhi coordinates', () => {
      const coord = findCoordinatesForAddress('dwarka-delhi');
      expect(coord).not.toBeNull();
      expect(coord!.lat).toBeCloseTo(28.5921, 4);
      expect(coord!.lng).toBeCloseTo(77.0460, 4);
      expect(coord!.isHill).toBeFalsy();
    });

    test('dwarka-gujarat resolves to Gujarat coordinates', () => {
      const coord = findCoordinatesForAddress('dwarka-gujarat');
      expect(coord).not.toBeNull();
      expect(coord!.lat).toBeCloseTo(22.2442, 4);
      expect(coord!.lng).toBeCloseTo(68.9685, 4);
      expect(coord!.isHill).toBeFalsy();
    });
  });

  test.describe('2. Legacy Default Aliases Backward Compatibility', () => {
    test('legacy "vaishali" defaults to Vaishali, Ghaziabad (UP)', () => {
      const coord = findCoordinatesForAddress('vaishali');
      expect(coord).not.toBeNull();
      expect(coord!.lat).toBeCloseTo(28.6472, 4);
      expect(coord!.lng).toBeCloseTo(77.3397, 4);

      expect(getLocationState('vaishali')).toBe('Uttar Pradesh');
      expect(getDestinationImage('vaishali')).toBe('/destinations/ghaziabad.webp');
    });

    test('legacy "srinagar" defaults to Srinagar, Jammu & Kashmir', () => {
      const coord = findCoordinatesForAddress('srinagar');
      expect(coord).not.toBeNull();
      expect(coord!.lat).toBeCloseTo(34.0837, 4);
      expect(coord!.lng).toBeCloseTo(74.7973, 4);
      expect(coord!.isHill).toBe(true);

      expect(getLocationState('srinagar')).toBe('Jammu & Kashmir');
      expect(getDestinationImage('srinagar')).toBe('/destinations/srinagar.webp');
    });

    test('legacy "dwarka" defaults to Dwarka, Delhi', () => {
      const coord = findCoordinatesForAddress('dwarka');
      expect(coord).not.toBeNull();
      expect(coord!.lat).toBeCloseTo(28.5921, 4);
      expect(coord!.lng).toBeCloseTo(77.0460, 4);

      expect(getLocationState('dwarka')).toBe('Delhi');
      expect(getDestinationImage('dwarka')).toBe('/destinations/delhi.webp');
    });
  });

  test.describe('3. Explicit ID Precedence & Qualified String Resolution', () => {
    test('"Vaishali, Ghaziabad" resolves to Ghaziabad (UP), not Bihar', () => {
      const coord = findCoordinatesForAddress('Vaishali, Ghaziabad');
      expect(coord).not.toBeNull();
      expect(coord!.lat).toBeCloseTo(28.6472, 4);
      expect(coord!.lng).toBeCloseTo(77.3397, 4);

      expect(getLocationState('Vaishali, Ghaziabad')).toBe('Uttar Pradesh');
      expect(getDestinationImage('Vaishali, Ghaziabad')).toBe('/destinations/ghaziabad.webp');
    });

    test('"Vaishali, Bihar" resolves to Bihar, not Ghaziabad', () => {
      const coord = findCoordinatesForAddress('Vaishali, Bihar');
      expect(coord).not.toBeNull();
      expect(coord!.lat).toBeCloseTo(25.9868, 4);
      expect(coord!.lng).toBeCloseTo(85.1270, 4);

      expect(getLocationState('Vaishali, Bihar')).toBe('Bihar');
      expect(getDestinationImage('Vaishali, Bihar')).toBe('/destinations/vaishali-bihar.webp');
      expect(getDestinationImage('vaishali-bihar')).toBe('/destinations/vaishali-bihar.webp');
    });

    test('"Srinagar Garhwal, Uttarakhand" resolves to Garhwal (UK), not J&K', () => {
      const coord = findCoordinatesForAddress('Srinagar Garhwal, Uttarakhand');
      expect(coord).not.toBeNull();
      expect(coord!.lat).toBeCloseTo(30.2220, 4);
      expect(coord!.lng).toBeCloseTo(78.7840, 4);
      expect(coord!.isHill).toBe(true);

      expect(getLocationState('Srinagar Garhwal, Uttarakhand')).toBe('Uttarakhand');
      expect(getDestinationImage('srinagar-garhwal')).toBe('/destinations/srinagar-garhwal.webp');
      expect(getDestinationImage('Srinagar Garhwal, Uttarakhand')).toBe('/destinations/srinagar-garhwal.webp');
    });

    test('"Srinagar, Jammu & Kashmir" resolves to J&K, not Garhwal', () => {
      const coord = findCoordinatesForAddress('Srinagar, Jammu & Kashmir');
      expect(coord).not.toBeNull();
      expect(coord!.lat).toBeCloseTo(34.0837, 4);
      expect(coord!.lng).toBeCloseTo(74.7973, 4);
      expect(coord!.isHill).toBe(true);

      expect(getLocationState('Srinagar, Jammu & Kashmir')).toBe('Jammu & Kashmir');
      expect(getDestinationImage('srinagar-jammu-kashmir')).toBe('/destinations/srinagar.webp');
    });

    test('"Dwarka, Delhi" resolves to Delhi, not Gujarat', () => {
      const coord = findCoordinatesForAddress('Dwarka, Delhi');
      expect(coord).not.toBeNull();
      expect(coord!.lat).toBeCloseTo(28.5921, 4);
      expect(coord!.lng).toBeCloseTo(77.0460, 4);

      expect(getLocationState('Dwarka, Delhi')).toBe('Delhi');
      expect(getDestinationImage('dwarka-delhi')).toBe('/destinations/delhi.webp');
    });

    test('"Dwarka, Gujarat" resolves to Gujarat, not Delhi', () => {
      const coord = findCoordinatesForAddress('Dwarka, Gujarat');
      expect(coord).not.toBeNull();
      expect(coord!.lat).toBeCloseTo(22.2442, 4);
      expect(coord!.lng).toBeCloseTo(68.9685, 4);

      expect(getLocationState('Dwarka, Gujarat')).toBe('Gujarat');
      expect(getDestinationImage('dwarka-gujarat')).toBe('/destinations/dwarka-gujarat.webp');
      expect(getDestinationImage('Dwarka, Gujarat')).toBe('/destinations/dwarka-gujarat.webp');
    });
  });

  test.describe('4. Distance Disambiguation (Geographical Separation Proof)', () => {
    test('Delhi to Dwarka (Delhi) vs Dwarka (Gujarat) distance separation', () => {
      const localResult = resolveAccurateRoute('Delhi', 'Dwarka, Delhi');
      const interResult = resolveAccurateRoute('Delhi', 'Dwarka, Gujarat');

      expect(localResult.distanceKm).toBeLessThan(50);
      expect(interResult.distanceKm).toBeGreaterThan(1000);
      expect(interResult.distanceKm - localResult.distanceKm).toBeGreaterThan(1000);
    });

    test('Noida to Vaishali (Ghaziabad) vs Vaishali (Bihar) distance separation', () => {
      const localResult = resolveAccurateRoute('Noida', 'Vaishali, Ghaziabad');
      const biharResult = resolveAccurateRoute('Noida', 'Vaishali, Bihar');

      expect(localResult.distanceKm).toBeLessThan(35);
      expect(biharResult.distanceKm).toBeGreaterThan(800);
      expect(biharResult.distanceKm - localResult.distanceKm).toBeGreaterThan(800);
    });

    test('Dehradun to Srinagar Garhwal vs Srinagar J&K terrain and distance separation', () => {
      const garhwalResult = resolveAccurateRoute('Dehradun', 'Srinagar Garhwal, Uttarakhand');
      const jkResult = resolveAccurateRoute('Dehradun', 'Srinagar, Jammu & Kashmir');

      expect(garhwalResult.isHillRoute).toBe(true);
      expect(jkResult.isHillRoute).toBe(true);

      expect(garhwalResult.distanceKm).toBeLessThan(250);
      expect(jkResult.distanceKm).toBeGreaterThan(600);
    });
  });

  test.describe('5. Autocomplete Registry Structure', () => {
    test('POPULAR_AUTOCOMPLETE_CITIES contains all 6 qualified entries', () => {
      const names = POPULAR_AUTOCOMPLETE_CITIES.map((c) => c.name);

      expect(names).toContain('Vaishali, Ghaziabad');
      expect(names).toContain('Vaishali, Bihar');
      expect(names).toContain('Srinagar Garhwal, Uttarakhand');
      expect(names).toContain('Srinagar, Jammu & Kashmir');
      expect(names).toContain('Dwarka, Delhi');
      expect(names).toContain('Dwarka, Gujarat');
    });

    test('POPULAR_AUTOCOMPLETE_CITIES has accurate associated states', () => {
      const map = new Map(POPULAR_AUTOCOMPLETE_CITIES.map((c) => [c.name, c.state]));

      expect(map.get('Vaishali, Ghaziabad')).toBe('Uttar Pradesh');
      expect(map.get('Vaishali, Bihar')).toBe('Bihar');
      expect(map.get('Srinagar Garhwal, Uttarakhand')).toBe('Uttarakhand');
      expect(map.get('Srinagar, Jammu & Kashmir')).toBe('Jammu & Kashmir');
      expect(map.get('Dwarka, Delhi')).toBe('Delhi');
      expect(map.get('Dwarka, Gujarat')).toBe('Gujarat');
    });

    test('No ambiguous bare duplicate names exist in autocomplete', () => {
      const gujaratDwarka = POPULAR_AUTOCOMPLETE_CITIES.find(
        (c) => c.name === 'Dwarka' && c.state === 'Gujarat'
      );
      expect(gujaratDwarka).toBeUndefined();

      const biharVaishali = POPULAR_AUTOCOMPLETE_CITIES.find(
        (c) => c.name === 'Vaishali' && c.state === 'Bihar'
      );
      expect(biharVaishali).toBeUndefined();
    });
  });

  test.describe('6. Negative & Boundary Cases', () => {
    test('Unrelated addresses do not resolve to disambiguated identities', () => {
      const coord = findCoordinatesForAddress('123 Random Road, Pune, Maharashtra');
      expect(coord).not.toBeNull();
      // Should resolve to Pune, not Vaishali/Srinagar/Dwarka
      expect(coord!.lat).toBeCloseTo(18.5204, 1);
    });

    test('Empty address returns null safely', () => {
      expect(findCoordinatesForAddress('')).toBeNull();
    });
  });

  test.describe('7. Production Fare Engine Compatibility', () => {
    test('One-way fare calculation succeeds without NaN or error for all 6 locations', () => {
      const testCases = [
        { origin: 'Delhi', dest: 'Dwarka, Delhi' },
        { origin: 'Delhi', dest: 'Dwarka, Gujarat' },
        { origin: 'Delhi', dest: 'Vaishali, Ghaziabad' },
        { origin: 'Delhi', dest: 'Vaishali, Bihar' },
        { origin: 'Delhi', dest: 'Srinagar Garhwal, Uttarakhand' },
        { origin: 'Delhi', dest: 'Srinagar, Jammu & Kashmir' },
      ];

      for (const tc of testCases) {
        const fare = resolveOneWayFare(tc.origin, tc.dest);
        expect(fare).not.toBeNull();
        expect(fare!.sedanFare).toBeGreaterThan(0);
        expect(Number.isNaN(fare!.sedanFare)).toBe(false);
        expect(fare!.distanceKm).toBeGreaterThan(0);
      }
    });

    test('Inter-state Gujarat fare is substantially higher than local Delhi fare for Dwarka', () => {
      const localFare = resolveOneWayFare('Delhi', 'Dwarka, Delhi');
      const gujaratFare = resolveOneWayFare('Delhi', 'Dwarka, Gujarat');

      expect(localFare).not.toBeNull();
      expect(gujaratFare).not.toBeNull();
      expect(gujaratFare!.sedanFare).toBeGreaterThan(localFare!.sedanFare * 10);
    });

    test('Bihar fare is substantially higher than Ghaziabad fare for Vaishali', () => {
      const ghaziabadFare = resolveOneWayFare('Delhi', 'Vaishali, Ghaziabad');
      const biharFare = resolveOneWayFare('Delhi', 'Vaishali, Bihar');

      expect(ghaziabadFare).not.toBeNull();
      expect(biharFare).not.toBeNull();
      expect(biharFare!.sedanFare).toBeGreaterThan(ghaziabadFare!.sedanFare * 10);
    });
  });
});
