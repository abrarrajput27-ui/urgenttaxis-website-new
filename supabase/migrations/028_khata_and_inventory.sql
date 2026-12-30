-- Additive Khatabook-style Udhar Khata, Cashbook, Expense & Inventory Management System
-- Strictly additive: does not alter any existing Urgent Taxis tables.

CREATE TABLE IF NOT EXISTS public.khata_parties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  party_name TEXT NOT NULL,
  party_type TEXT NOT NULL CHECK (party_type IN ('customer', 'owner', 'driver', 'vendor', 'fuel_station', 'workshop', 'spare_parts_supplier', 'travel_agent', 'employee', 'other')),
  mobile TEXT NOT NULL,
  alternate_mobile TEXT,
  whatsapp_number TEXT,
  email TEXT,
  address TEXT,
  city TEXT,
  state TEXT,
  gstin TEXT,
  opening_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  opening_balance_direction TEXT NOT NULL DEFAULT 'receivable' CHECK (opening_balance_direction IN ('receivable', 'payable')),
  opening_balance_date TIMESTAMPTZ DEFAULT now(),
  credit_limit NUMERIC(12,2) DEFAULT 0,
  payment_terms TEXT,
  due_days INTEGER DEFAULT 0,
  notes TEXT,
  tags TEXT[] DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT true,
  linked_customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  linked_driver_id UUID REFERENCES public.drivers(id) ON DELETE SET NULL,
  linked_vendor_id UUID REFERENCES public.vendors(id) ON DELETE SET NULL,
  created_by UUID,
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_khata_parties_mobile ON public.khata_parties(mobile);
CREATE INDEX IF NOT EXISTS idx_khata_parties_type ON public.khata_parties(party_type);

CREATE TABLE IF NOT EXISTS public.khata_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_name TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('office_cash', 'petty_cash', 'bank', 'upi', 'other')),
  opening_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.khata_ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  party_id UUID NOT NULL REFERENCES public.khata_parties(id) ON DELETE RESTRICT,
  entry_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  entry_type TEXT NOT NULL CHECK (entry_type IN ('udhar', 'jama', 'payment_received', 'payment_made', 'advance', 'refund', 'adjustment', 'credit_note', 'debit_note', 'purchase_credit', 'sale_credit', 'reversal')),
  direction TEXT NOT NULL CHECK (direction IN ('debit', 'credit')),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  payment_mode TEXT,
  account_id UUID REFERENCES public.khata_accounts(id) ON DELETE SET NULL,
  reference_number TEXT UNIQUE,
  due_date TIMESTAMPTZ,
  description TEXT,
  notes TEXT,
  linked_booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
  linked_invoice_id UUID REFERENCES public.invoices(id) ON DELETE SET NULL,
  reversal_of_id UUID REFERENCES public.khata_ledger_entries(id) ON DELETE SET NULL,
  is_reversed BOOLEAN NOT NULL DEFAULT false,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_khata_ledger_party ON public.khata_ledger_entries(party_id, entry_date DESC);

CREATE TABLE IF NOT EXISTS public.khata_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  gst_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  payment_mode TEXT NOT NULL DEFAULT 'cash',
  account_id UUID REFERENCES public.khata_accounts(id) ON DELETE SET NULL,
  party_id UUID REFERENCES public.khata_parties(id) ON DELETE SET NULL,
  vehicle_id UUID REFERENCES public.actual_fleet(id) ON DELETE SET NULL,
  driver_id UUID REFERENCES public.drivers(id) ON DELETE SET NULL,
  booking_reference TEXT,
  reference_number TEXT UNIQUE,
  notes TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_name TEXT NOT NULL,
  sku TEXT UNIQUE NOT NULL,
  barcode TEXT,
  category TEXT NOT NULL,
  brand TEXT,
  description TEXT,
  unit TEXT NOT NULL DEFAULT 'Pieces',
  purchase_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  selling_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  gst_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  opening_stock NUMERIC(12,3) NOT NULL DEFAULT 0,
  minimum_stock NUMERIC(12,3) NOT NULL DEFAULT 0,
  reorder_level NUMERIC(12,3) NOT NULL DEFAULT 0,
  preferred_vendor_id UUID REFERENCES public.khata_parties(id) ON DELETE SET NULL,
  storage_location TEXT NOT NULL DEFAULT 'Main Store',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.inventory_stock_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('opening_stock', 'stock_in', 'stock_out', 'purchase', 'sale', 'vehicle_consumption', 'workshop_consumption', 'return', 'transfer_in', 'transfer_out', 'adjustment', 'damaged_lost')),
  quantity NUMERIC(12,3) NOT NULL CHECK (quantity > 0),
  unit_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  location TEXT NOT NULL DEFAULT 'Main Store',
  reference_number TEXT UNIQUE,
  notes TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inventory_tx_item ON public.inventory_stock_transactions(item_id, created_at DESC);

ALTER TABLE public.khata_parties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.khata_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.khata_ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.khata_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_stock_transactions ENABLE ROW LEVEL SECURITY;
