import type { CentralFareConfig } from '../pricing/demand-surge';

export interface ProposedFieldChange {
  field: string;
  label: string;
  oldValue: string | number | boolean;
  newValue: string | number | boolean;
}

export interface ParsedAdminCommand {
  kind: 'fare_config_update' | 'fare_rollback' | 'blocked' | 'unknown';
  summary: string;
  changes: ProposedFieldChange[];
  nextConfig?: CentralFareConfig;
  defaultPublishMode: 'save_draft' | 'approve_publish';
  requiresSuperAdminToPublish: boolean;
  impactNote: string;
  blockReason?: string;
}

const VEHICLE_MATCHERS: Array<{ key: string; patterns: RegExp[]; label: string }> = [
  { key: 'hatchback', patterns: [/hatchback/i, /wagonr/i, /swift/i], label: 'Hatchback' },
  { key: 'sedan', patterns: [/sedan/i, /dzire/i, /etios/i], label: 'Sedan' },
  { key: 'ertiga', patterns: [/ertiga/i, /suv-?muv/i, /xl6/i], label: 'Ertiga / SUV-MUV' },
  { key: 'innova_crysta', patterns: [/innova\s*crysta/i, /crysta/i], label: 'Innova Crysta' },
];

function extractTargetNumber(text: string): number | null {
  // Handle "80% se 85%", "80 to 85%", "from 80 to 85", or single "85%" / "15"
  const rangeMatch = text.match(/(\d+(?:\.\d+)?)\s*%?\s*(?:se|to|->|→)\s*(\d+(?:\.\d+)?)\s*%?/i);
  if (rangeMatch) {
    return Number(rangeMatch[2]);
  }
  const nums = text.match(/\d+(?:\.\d+)?/g);
  if (!nums || nums.length === 0) return null;
  return Number(nums[nums.length - 1]);
}

export function parseAdminChatCommand(
  rawMessage: string,
  currentConfig: CentralFareConfig,
  hasAuditHistory: boolean,
): ParsedAdminCommand {
  const text = (rawMessage || '').trim();
  const lower = text.toLowerCase();

  // Safety blocks: never bypass WhatsApp dry-run, never send live messages, never expose secrets or deploy
  if (
    /whatsapp.*dry.?run.*false|disable.*dry.?run|send.*live.*whatsapp|broadcast.*now|reveal.*secret|api.?key|service.?role|deploy.*now|dns/i.test(
      lower,
    )
  ) {
    return {
      kind: 'blocked',
      summary: 'Blocked by Urgent Taxis safety policy',
      changes: [],
      defaultPublishMode: 'save_draft',
      requiresSuperAdminToPublish: true,
      impactNote: 'No changes prepared.',
      blockReason:
        'Credentials, live WhatsApp messaging, WHATSAPP_TEMPLATES_DRY_RUN changes, DNS, and deployments cannot be triggered from Admin Chat.',
    };
  }

  // Rollback intent
  if (/rollback|revert|undo\s+(last|previous)\s+(fare|rate|config)/i.test(lower)) {
    if (!hasAuditHistory) {
      return {
        kind: 'blocked',
        summary: 'No previous configuration snapshot available for rollback',
        changes: [],
        defaultPublishMode: 'approve_publish',
        requiresSuperAdminToPublish: true,
        impactNote: 'Audit history currently has no prior snapshot to restore.',
        blockReason: 'No prior fare configuration snapshot found in pricing_audit_history.',
      };
    }
    return {
      kind: 'fare_rollback',
      summary: 'Rollback central fare configuration to the previous archived snapshot',
      changes: [
        {
          field: 'version',
          label: 'Active Config Version',
          oldValue: currentConfig.version,
          newValue: 'Previous Snapshot',
        },
      ],
      defaultPublishMode: 'approve_publish',
      requiresSuperAdminToPublish: true,
      impactNote:
        'Restores the previous approved configuration as a new active version. Existing booking snapshots remain unchanged.',
    };
  }

  const next: CentralFareConfig = structuredClone(currentConfig);
  const changes: ProposedFieldChange[] = [];

  // 1. Low-demand vs Standard surge matrix updates
  const isLowDemand = /low[\s-]*demand|low\s+demand|chakrata|munsiyari|binsar|chaukori|auli|chopta|sankri/i.test(
    lower,
  );
  const isStandard = /\bstandard\b/i.test(lower);

  if (/\b(enable|activate|approve)\b.*\bstandard\b.*\bsurge\b/i.test(lower)) {
    changes.push({
      field: 'standardApproved',
      label: 'Standard-Route Surge Enabled',
      oldValue: currentConfig.standardApproved,
      newValue: true,
    });
    next.standardApproved = true;
  } else if (/\b(disable|deactivate)\b.*\bstandard\b.*\bsurge\b/i.test(lower)) {
    changes.push({
      field: 'standardApproved',
      label: 'Standard-Route Surge Enabled',
      oldValue: currentConfig.standardApproved,
      newValue: false,
    });
    next.standardApproved = false;
  }

  const targetVal = extractTargetNumber(text);

  if ((isLowDemand || isStandard) && targetVal !== null && !/per\s*km|rate|gst|advance|balance/i.test(lower)) {
    if (targetVal < 0 || targetVal > 300) {
      return {
        kind: 'blocked',
        summary: 'Percentage out of safe bounds (0% - 300%)',
        changes: [],
        defaultPublishMode: 'save_draft',
        requiresSuperAdminToPublish: true,
        impactNote: 'Value rejected by validation.',
        blockReason: `Requested percentage ${targetVal}% is outside allowed range (0% to 300%).`,
      };
    }

    const isFestival = /festival|holi|diwali|christmas|new\s*year|eid|dussehra/i.test(lower);
    const isWeekend = /weekend|saturday|sunday|friday|thursday/i.test(lower);

    let tierKey: 'normal' | 'weekend' | 'festival' | 'festivalWeekend' = 'normal';
    let tierLabel = 'Normal Day (%)';
    if (isFestival && isWeekend) {
      tierKey = 'festivalWeekend';
      tierLabel = 'Festival + Weekend (%)';
    } else if (isFestival) {
      tierKey = 'festival';
      tierLabel = 'Festival (%)';
    } else if (isWeekend) {
      tierKey = 'weekend';
      tierLabel = 'Normal Weekend (%)';
    }

    if (isLowDemand) {
      const oldVal = currentConfig.lowDemandMatrix[tierKey];
      next.lowDemandMatrix[tierKey] = targetVal;
      changes.push({
        field: `lowDemandMatrix.${tierKey}`,
        label: `Low-Demand ${tierLabel}`,
        oldValue: `${oldVal}%`,
        newValue: `${targetVal}%`,
      });
    } else if (isStandard) {
      const oldVal = currentConfig.standardMatrix[tierKey];
      next.standardMatrix[tierKey] = targetVal;
      changes.push({
        field: `standardMatrix.${tierKey}`,
        label: `Standard ${tierLabel}`,
        oldValue: `${oldVal}%`,
        newValue: `${targetVal}%`,
      });
    }
  }

  // 2. Vehicle per-km rate updates
  for (const vm of VEHICLE_MATCHERS) {
    if (vm.patterns.some((p) => p.test(lower)) && targetVal !== null) {
      const idx = next.vehicleRates.findIndex((v) => v.categoryKey === vm.key);
      if (idx >= 0) {
        if (targetVal < 5 || targetVal > 200) {
          return {
            kind: 'blocked',
            summary: 'Vehicle per-km rate out of safe bounds (₹5 - ₹200/km)',
            changes: [],
            defaultPublishMode: 'save_draft',
            requiresSuperAdminToPublish: true,
            impactNote: 'Value rejected by validation.',
            blockReason: `Requested rate ₹${targetVal}/km is outside allowed range (₹5 - ₹200).`,
          };
        }
        const oldRate = next.vehicleRates[idx].perKmRate;
        next.vehicleRates[idx].perKmRate = targetVal;
        next.vehicleRates[idx].extraKmRate = targetVal;
        changes.push({
          field: `vehicleRates.${vm.key}.perKmRate`,
          label: `${vm.label} Per-KM Rate`,
          oldValue: `₹${oldRate}/km`,
          newValue: `₹${targetVal}/km`,
        });
      }
    }
  }

  // 3. GST / Advance / Balance updates
  if (/\bgst\b/i.test(lower) && targetVal !== null) {
    if (targetVal < 0 || targetVal > 28) {
      return {
        kind: 'blocked',
        summary: 'GST percentage out of valid bounds (0% - 28%)',
        changes: [],
        defaultPublishMode: 'save_draft',
        requiresSuperAdminToPublish: true,
        impactNote: 'Value rejected by validation.',
        blockReason: `Requested GST ${targetVal}% is outside allowed range (0% - 28%).`,
      };
    }
    const oldGst = currentConfig.taxAndPayment.gstPercent;
    next.taxAndPayment.gstPercent = targetVal;
    changes.push({
      field: 'taxAndPayment.gstPercent',
      label: 'GST (%)',
      oldValue: `${oldGst}%`,
      newValue: `${targetVal}%`,
    });
  }

  if (/\badvance\b/i.test(lower) && targetVal !== null && targetVal >= 0 && targetVal <= 100) {
    const oldAdv = currentConfig.taxAndPayment.advancePercent;
    next.taxAndPayment.advancePercent = targetVal;
    next.taxAndPayment.balancePercent = Math.max(0, 100 - targetVal);
    changes.push({
      field: 'taxAndPayment.advancePercent',
      label: 'Advance / Balance Split',
      oldValue: `${oldAdv}% / ${currentConfig.taxAndPayment.balancePercent}%`,
      newValue: `${targetVal}% / ${next.taxAndPayment.balancePercent}%`,
    });
  }

  // 4. Low-demand destination add / disable / enable
  const addDestMatch = text.match(/add\s+low[\s-]*demand\s+(?:destination\s+)?([A-Za-z][A-Za-z\s]{1,30}?)(?:\s+in\s+([A-Za-z\s]{2,25}))?$/i);
  if (addDestMatch) {
    const name = addDestMatch[1].trim();
    const state = (addDestMatch[2] || 'Uttarakhand').trim();
    const exists = next.lowDemandDestinations.some(
      (d) => d.canonicalName.toLowerCase() === name.toLowerCase(),
    );
    if (!exists) {
      next.lowDemandDestinations.push({
        id: `ld-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        canonicalName: name,
        state,
        aliases: [name.toLowerCase()],
        classification: 'LOW_DEMAND',
        normalPercent: next.lowDemandMatrix.normal,
        weekendPercent: next.lowDemandMatrix.weekend,
        festivalPercent: next.lowDemandMatrix.festival,
        festivalWeekendPercent: next.lowDemandMatrix.festivalWeekend,
        outboundApplicable: true,
        returnApplicable: true,
        active: true,
      });
      changes.push({
        field: 'lowDemandDestinations',
        label: 'Add Low-Demand Destination',
        oldValue: 'Not Listed',
        newValue: `${name} (${state})`,
      });
    }
  }

  const toggleDestMatch = text.match(/(enable|disable)\s+low[\s-]*demand\s+(?:destination\s+)?([A-Za-z][A-Za-z\s]{1,30})/i);
  if (toggleDestMatch) {
    const enable = toggleDestMatch[1].toLowerCase() === 'enable';
    const name = toggleDestMatch[2].trim().toLowerCase();
    const dest = next.lowDemandDestinations.find(
      (d) => d.canonicalName.toLowerCase() === name || d.aliases.some((a) => a.toLowerCase() === name),
    );
    if (dest) {
      const oldActive = dest.active;
      dest.active = enable;
      changes.push({
        field: `lowDemandDestinations.${dest.id}.active`,
        label: `Low-Demand ${dest.canonicalName}`,
        oldValue: oldActive ? 'Active' : 'Disabled',
        newValue: enable ? 'Active' : 'Disabled',
      });
    }
  }

  if (changes.length === 0) {
    return {
      kind: 'unknown',
      summary: 'Could not map instruction to an authorized setting yet',
      changes: [],
      defaultPublishMode: 'save_draft',
      requiresSuperAdminToPublish: true,
      impactNote:
        'Try examples like: "Weekend par low-demand routes ka fare 80% se 85% kar do", "Sedan per km 15 kar do", "Add low demand destination Kausani in Uttarakhand", or "Rollback last fare change".',
    };
  }

  return {
    kind: 'fare_config_update',
    summary: `Prepared ${changes.length} central fare configuration change${changes.length > 1 ? 's' : ''}`,
    changes,
    nextConfig: next,
    defaultPublishMode: 'approve_publish',
    requiresSuperAdminToPublish: true,
    impactNote:
      'Saving as Draft updates preview only. Approve & Publish Live updates Supabase (fqkgvdiaknljszwhzorr) and website fare APIs immediately while preserving existing booking snapshots.',
  };
}
