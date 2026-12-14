import assert from 'node:assert/strict';

const dataLayer: Array<Record<string, unknown>> = [];
const sessionMem = new Map<string, string>();
const localMem = new Map<string, string>();

(globalThis as unknown as { window: unknown }).window = {
  dataLayer,
  sessionStorage: {
    getItem: (k: string) => sessionMem.get(k) ?? null,
    setItem: (k: string, v: string) => sessionMem.set(k, v),
  },
  localStorage: {
    getItem: (k: string) => localMem.get(k) ?? null,
    setItem: (k: string, v: string) => localMem.set(k, v),
  },
};

import {
  trackPhoneCall,
  trackWhatsAppClick,
  trackFareSearchCompleted,
  trackBookingCompleted,
} from './analytics';

// 1. Phone, WhatsApp, Fare Search events
trackPhoneCall('Header Mobile', 'public');
trackWhatsAppClick('Header Mobile', 'public');
trackFareSearchCompleted('one_way', 'Ghaziabad', 'Agra', 3499);

assert.equal(dataLayer.length, 3);
assert.equal(dataLayer[0].event, 'phone_call_click');
assert.equal(dataLayer[0].click_location, 'Header Mobile');
assert.equal(dataLayer[1].event, 'whatsapp_click');
assert.equal(dataLayer[1].click_location, 'Header Mobile');
assert.equal(dataLayer[2].event, 'fare_search_completed');
assert.equal(dataLayer[2].estimated_fare_inr, 3499);

// 2. Duplicate booking_completed protection across checkout + confirmation + refresh
trackBookingCompleted('Sedan', 4000, 'one_way', 'Delhi', 'Agra', 'UT-TEST-001');
trackBookingCompleted('Sedan', 4000, 'one_way', 'Delhi', 'Agra', 'UT-TEST-001');
// Simulate confirmation page refresh where sessionStorage/localStorage persists
trackBookingCompleted('Sedan', 4000, 'one_way', 'Delhi', 'Agra', 'UT-TEST-001');

const bookingEvents1 = dataLayer.filter((e) => e.event === 'booking_completed');
assert.equal(bookingEvents1.length, 1);
assert.equal('bookingReference' in bookingEvents1[0], false);

// 3. Separate booking with different reference fires cleanly
trackBookingCompleted('Ertiga', 5200, 'round_trip', 'Noida', 'Haridwar', 'UT-TEST-002');
const bookingEvents2 = dataLayer.filter((e) => e.event === 'booking_completed');
assert.equal(bookingEvents2.length, 2);

console.log('ALL ANALYTICS & DEDUPLICATION TESTS PASSED');
