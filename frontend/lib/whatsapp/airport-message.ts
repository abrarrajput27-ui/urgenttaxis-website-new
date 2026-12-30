export interface AirportMessageOptions {
  vehicleName: string;
  vehicleCategory?: string;
  origin: string;
  destination: string;
  fare?: number;
  capacity?: string;
  flightDetails?: string;
  travelDate?: string;
  travelTime?: string;
}

export function buildAirportWhatsAppMessage(opts: AirportMessageOptions): string {
  const lines: string[] = [];
  lines.push('Hello Urgent Taxis! 👋');
  lines.push('');
  lines.push(`I would like to book a ${opts.vehicleName} for airport transfer from ${opts.origin} to ${opts.destination}.`);
  if (opts.fare) {
    lines.push(`• Fixed Fare: ₹${opts.fare.toLocaleString('en-IN')} (toll & parking extra)`);
  }
  if (opts.capacity) {
    lines.push(`• Capacity: ${opts.capacity}`);
  }

  const hasFlight = Boolean(opts.flightDetails && opts.flightDetails.trim());
  const hasDateTime = Boolean((opts.travelDate && opts.travelDate.trim()) || (opts.travelTime && opts.travelTime.trim()));

  if (hasFlight) {
    lines.push(`• Flight / Terminal: ${opts.flightDetails!.trim()}`);
  }
  if (hasDateTime) {
    const dtParts = [opts.travelDate?.trim(), opts.travelTime?.trim()].filter(Boolean);
    lines.push(`• Travel Date & Time: ${dtParts.join(', ')}`);
  }

  lines.push('');

  if (!hasFlight && !hasDateTime) {
    lines.push('Please let me know cab availability. I will provide my flight number, terminal (T1/T2/T3), and pickup time.');
  } else if (!hasFlight) {
    lines.push('Please let me know cab availability. I will provide my flight number and terminal (T1/T2/T3).');
  } else if (!hasDateTime) {
    lines.push('Please let me know cab availability. I will provide my pickup date and time.');
  } else {
    lines.push('Please confirm cab availability and driver assignment.');
  }

  return lines.join('\n');
}
