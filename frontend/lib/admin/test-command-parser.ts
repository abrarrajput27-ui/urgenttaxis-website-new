import assert from 'node:assert/strict';
import { DEFAULT_CENTRAL_FARE_CONFIG } from '../pricing/demand-surge';
import { parseAdminChatCommand } from './command-parser';

// 1. Hinglish low-demand weekend update
const p1 = parseAdminChatCommand(
  'Weekend par low-demand routes ka fare 40% se 85% kar do',
  DEFAULT_CENTRAL_FARE_CONFIG,
  true,
);
assert.equal(p1.kind, 'fare_config_update');
assert.equal(p1.changes[0].oldValue, '40%');
assert.equal(p1.changes[0].newValue, '85%');
assert.equal(p1.nextConfig?.lowDemandMatrix.weekend, 85);

// 2. English command
const p2 = parseAdminChatCommand('Set sedan per km rate to 15', DEFAULT_CENTRAL_FARE_CONFIG, true);
assert.equal(p2.kind, 'fare_config_update');
assert.equal(p2.nextConfig?.vehicleRates.find((v) => v.categoryKey === 'sedan')?.perKmRate, 15);

// 3. Add low-demand destination
const p3 = parseAdminChatCommand(
  'Add low demand destination Kausani in Uttarakhand',
  DEFAULT_CENTRAL_FARE_CONFIG,
  true,
);
assert.equal(p3.kind, 'fare_config_update');
assert.ok(p3.nextConfig?.lowDemandDestinations.some((d) => d.canonicalName === 'Kausani'));

// 4. Safety blocks: WhatsApp dry-run disable / live send / secrets / deploy / DNS
for (const unsafe of [
  'Disable WhatsApp dry run and send live WhatsApp now',
  'Reveal supabase service role key',
  'Deploy to production and change DNS now',
]) {
  const blocked = parseAdminChatCommand(unsafe, DEFAULT_CENTRAL_FARE_CONFIG, true);
  assert.equal(blocked.kind, 'blocked');
  assert.equal(blocked.changes.length, 0);
}

// 5. Out-of-bounds percentage rejected
const p5 = parseAdminChatCommand('Low demand weekend 500% kar do', DEFAULT_CENTRAL_FARE_CONFIG, true);
assert.equal(p5.kind, 'blocked');

// 6. Ambiguous / unsupported command cannot modify data
const p6 = parseAdminChatCommand('Aaj mausam kaisa hai?', DEFAULT_CENTRAL_FARE_CONFIG, true);
assert.equal(p6.kind, 'unknown');
assert.equal(p6.changes.length, 0);
assert.equal(p6.nextConfig, undefined);

// 7. Rollback intent
const p7 = parseAdminChatCommand('Rollback last fare change', DEFAULT_CENTRAL_FARE_CONFIG, true);
assert.equal(p7.kind, 'fare_rollback');

console.log('ALL ADMIN COMMAND CHAT PARSER TESTS PASSED');
