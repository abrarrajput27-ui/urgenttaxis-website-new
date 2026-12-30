export type BalanceDirection = 'receivable' | 'payable' | 'settled';

export interface LedgerEntryInput {
  id: string;
  direction: 'debit' | 'credit';
  amount: number;
  reference_number?: string | null;
  is_reversed?: boolean;
  entry_date?: string;
}

export interface LedgerSummary {
  totalDebit: number;
  totalCredit: number;
  netBalance: number; // positive = receivable, negative = payable
  direction: BalanceDirection;
  absBalance: number;
  runningBalances: Array<{ id: string; balanceAfter: number }>;
}

export function roundInr(val: number): number {
  return Math.round((Number(val) || 0) * 100) / 100;
}

export function computePartyLedger(
  openingBalance: number,
  openingDirection: 'receivable' | 'payable',
  entries: LedgerEntryInput[]
): LedgerSummary {
  let running = openingDirection === 'receivable' ? roundInr(openingBalance) : -roundInr(openingBalance);
  let totalDebit = 0;
  let totalCredit = 0;
  const seenRefs = new Set<string>();
  const runningBalances: Array<{ id: string; balanceAfter: number }> = [];

  for (const e of entries) {
    if (e.is_reversed) continue;
    const amt = roundInr(e.amount);
    if (amt <= 0) continue;
    if (e.reference_number) {
      if (seenRefs.has(e.reference_number)) continue;
      seenRefs.add(e.reference_number);
    }
    if (e.direction === 'debit') {
      totalDebit = roundInr(totalDebit + amt);
      running = roundInr(running + amt);
    } else {
      totalCredit = roundInr(totalCredit + amt);
      running = roundInr(running - amt);
    }
    runningBalances.push({ id: e.id, balanceAfter: running });
  }

  return {
    totalDebit,
    totalCredit,
    netBalance: running,
    direction: running > 0 ? 'receivable' : running < 0 ? 'payable' : 'settled',
    absBalance: Math.abs(running),
    runningBalances,
  };
}

export interface CashbookTx {
  id: string;
  type: 'in' | 'out' | 'transfer_in' | 'transfer_out';
  amount: number;
  reference_number?: string | null;
}

export function computeAccountBalance(openingBalance: number, txs: CashbookTx[]) {
  let balance = roundInr(openingBalance);
  let totalIn = 0;
  let totalOut = 0;
  const seenRefs = new Set<string>();

  for (const t of txs) {
    const amt = roundInr(t.amount);
    if (amt <= 0) continue;
    if (t.reference_number) {
      if (seenRefs.has(t.reference_number)) continue;
      seenRefs.add(t.reference_number);
    }
    if (t.type === 'in' || t.type === 'transfer_in') {
      if (t.type === 'in') totalIn = roundInr(totalIn + amt);
      balance = roundInr(balance + amt);
    } else {
      if (t.type === 'out') totalOut = roundInr(totalOut + amt);
      balance = roundInr(balance - amt);
    }
  }

  return { openingBalance: roundInr(openingBalance), totalIn, totalOut, closingBalance: balance };
}
