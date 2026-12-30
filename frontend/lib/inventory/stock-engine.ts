export type StockMovementType =
  | 'opening_stock'
  | 'stock_in'
  | 'stock_out'
  | 'purchase'
  | 'sale'
  | 'vehicle_consumption'
  | 'workshop_consumption'
  | 'return'
  | 'transfer_in'
  | 'transfer_out'
  | 'adjustment'
  | 'damaged_lost';

export interface StockTxInput {
  id: string;
  movement_type: StockMovementType;
  quantity: number;
  unit_cost: number;
  reference_number?: string | null;
}

export interface StockValuationResult {
  currentStock: number;
  weightedAvgCost: number;
  totalValue: number;
}

const INBOUND_TYPES = new Set<StockMovementType>([
  'opening_stock',
  'stock_in',
  'purchase',
  'return',
  'transfer_in',
]);

export function computeStockValuation(
  txs: StockTxInput[],
  allowNegative = false
): StockValuationResult {
  let qty = 0;
  let totalCost = 0;
  const seenRefs = new Set<string>();

  for (const t of txs) {
    const q = Number(t.quantity) || 0;
    const c = Number(t.unit_cost) || 0;
    if (q <= 0) continue;
    if (t.reference_number) {
      if (seenRefs.has(t.reference_number)) continue;
      seenRefs.add(t.reference_number);
    }

    if (INBOUND_TYPES.has(t.movement_type)) {
      totalCost += q * c;
      qty += q;
    } else {
      if (!allowNegative && qty - q < 0) {
        throw new Error(`Insufficient stock: available ${qty}, requested ${q}`);
      }
      const avg = qty > 0 ? totalCost / qty : 0;
      qty -= q;
      totalCost = Math.max(0, totalCost - q * avg);
    }
  }

  const weightedAvgCost = qty > 0 ? Math.round((totalCost / qty) * 100) / 100 : 0;
  const totalValue = Math.round(totalCost * 100) / 100;
  return { currentStock: Math.round(qty * 1000) / 1000, weightedAvgCost, totalValue };
}
