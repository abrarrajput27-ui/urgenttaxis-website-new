'use client';

import { useEffect, useState } from 'react';
import { computeStockValuation } from '@/lib/inventory/stock-engine';

export default function InventoryClient() {
  const [items, setItems] = useState<any[]>([]);
  const [txs, setTxs] = useState<any[]>([]);
  const [setupRequired, setSetupRequired] = useState(false);
  const [query, setQuery] = useState('');
  const [itemModal, setItemModal] = useState(false);
  const [txModal, setTxModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!itemModal && !txModal) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (txModal) { setTxModal(false); return; }
      if (itemModal) { setItemModal(false); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [itemModal, txModal]);

  const [itemForm, setItemForm] = useState({
    item_name: '',
    sku: '',
    category: 'Vehicle Spare Parts',
    unit: 'Pieces',
    purchase_cost: '0',
    selling_price: '0',
    minimum_stock: '5',
  });
  const [txForm, setTxForm] = useState({
    item_id: '',
    movement_type: 'stock_in',
    quantity: '1',
    unit_cost: '0',
    notes: '',
  });

  async function loadAll() {
    const [iRes, tRes] = await Promise.all([
      fetch('/api/admin/inventory/items').then((r) => r.json()).catch(() => ({})),
      fetch('/api/admin/inventory/transactions').then((r) => r.json()).catch(() => ({})),
    ]);
    if ((iRes.setupRequired && String(iRes.message || '').includes('does not exist')) || (tRes.setupRequired && String(tRes.message || '').includes('does not exist'))) {
      setSetupRequired(true);
    } else {
      setSetupRequired(false);
    }
    setItems(iRes.items || []);
    setTxs(tRes.transactions || []);
  }

  useEffect(() => {
    void loadAll();
  }, []);

  const filteredItems = items.filter(
    (i) =>
      !query ||
      String(i.item_name || '').toLowerCase().includes(query.toLowerCase()) ||
      String(i.sku || '').toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Inventory, Stock &amp; Purchase Management</h1>
          <p className="text-sm text-slate-500">Spare parts, engine oil, tyres, stock in/out &amp; weighted-average valuation.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setItemModal(true)} className="px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold">
            + Add Item
          </button>
          <button onClick={() => setTxModal(true)} className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">
            + Stock In / Out
          </button>
        </div>
      </div>

      {setupRequired && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
          Database tables not yet created. Apply <code className="font-mono font-bold">028_khata_and_inventory.sql</code> and <code className="font-mono font-bold">029_khata_rls_and_purchases_sales.sql</code> to enable live persistence.
        </div>
      )}

      {msg && (
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-800 flex justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg(null)} className="font-bold">×</button>
        </div>
      )}

      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search item by name or SKU..."
        className="w-full sm:w-80 px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
      />

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
            <tr>
              <th className="p-3">Item / SKU</th>
              <th className="p-3">Category</th>
              <th className="p-3">Stock</th>
              <th className="p-3">Avg Cost</th>
              <th className="p-3">Valuation</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredItems.length === 0 ? (
              <tr><td colSpan={5} className="p-6 text-center text-slate-500">No inventory items found.</td></tr>
            ) : (
              filteredItems.map((it) => {
                const itTxs = txs.filter((t) => t.item_id === it.id);
                let val = { currentStock: Number(it.opening_stock || 0), weightedAvgCost: Number(it.purchase_cost || 0), totalValue: 0 };
                try {
                  if (itTxs.length > 0) val = computeStockValuation(itTxs);
                } catch {}
                const low = val.currentStock <= Number(it.minimum_stock || 0);
                return (
                  <tr key={it.id}>
                    <td className="p-3">
                      <div className="font-bold text-slate-900">{it.item_name}</div>
                      <div className="text-xs font-mono text-slate-500">{it.sku}</div>
                    </td>
                    <td className="p-3 text-xs text-slate-600">{it.category}</td>
                    <td className="p-3 font-bold">
                      <span className={low ? 'text-rose-700' : 'text-emerald-700'}>
                        {val.currentStock} {it.unit}
                      </span>
                    </td>
                    <td className="p-3 text-xs">₹{val.weightedAvgCost.toLocaleString('en-IN')}</td>
                    <td className="p-3 font-bold text-slate-900">₹{val.totalValue.toLocaleString('en-IN')}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Add Item Modal */}
      {itemModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              const res = await fetch('/api/admin/inventory/items', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(itemForm),
              });
              const json = await res.json();
              setSaving(false);
              setMsg(json.success ? 'Item saved.' : json.message || 'Failed');
              if (json.success) {
                setItemModal(false);
                void loadAll();
              }
            }}
            className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3"
          >
            <h3 className="text-base font-extrabold">Add Inventory Item</h3>
            <input required placeholder="Item Name *" value={itemForm.item_name} onChange={(e) => setItemForm({ ...itemForm, item_name: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <input required placeholder="SKU *" value={itemForm.sku} onChange={(e) => setItemForm({ ...itemForm, sku: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <div className="grid grid-cols-2 gap-2">
              <select value={itemForm.category} onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })} className="px-3 py-2 border rounded-lg text-sm bg-white">
                {['Vehicle Spare Parts', 'Engine Oil & Lubricants', 'Tyres & Tubes', 'Batteries', 'Cleaning Supplies', 'Office Supplies', 'General Goods'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select value={itemForm.unit} onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value })} className="px-3 py-2 border rounded-lg text-sm bg-white">
                {['Pieces', 'Units', 'Sets', 'Litres', 'Kilograms', 'Boxes'].map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" placeholder="Purchase Cost (₹)" value={itemForm.purchase_cost} onChange={(e) => setItemForm({ ...itemForm, purchase_cost: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
              <input type="number" placeholder="Min Stock Alert" value={itemForm.minimum_stock} onChange={(e) => setItemForm({ ...itemForm, minimum_stock: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setItemModal(false)} className="px-4 py-2 border rounded-lg text-xs font-semibold">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 bg-blue-700 text-white rounded-lg text-xs font-bold">{saving ? 'Saving...' : 'Save Item'}</button>
            </div>
          </form>
        </div>
      )}

      {/* Stock In / Out Modal */}
      {txModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              const res = await fetch('/api/admin/inventory/transactions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(txForm),
              });
              const json = await res.json();
              setSaving(false);
              setMsg(json.success ? 'Stock movement recorded.' : json.message || 'Failed');
              if (json.success) {
                setTxModal(false);
                void loadAll();
              }
            }}
            className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3"
          >
            <h3 className="text-base font-extrabold">Record Stock In / Out</h3>
            <select required value={txForm.item_id} onChange={(e) => setTxForm({ ...txForm, item_id: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm bg-white">
              <option value="">Select Item *</option>
              {items.map((i) => <option key={i.id} value={i.id}>{i.item_name} ({i.sku})</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select value={txForm.movement_type} onChange={(e) => setTxForm({ ...txForm, movement_type: e.target.value })} className="px-3 py-2 border rounded-lg text-sm bg-white">
                <option value="stock_in">Stock In</option>
                <option value="purchase">Purchase</option>
                <option value="stock_out">Stock Out</option>
                <option value="vehicle_consumption">Vehicle Consumption</option>
                <option value="sale">Sale</option>
              </select>
              <input required type="number" min="1" placeholder="Quantity *" value={txForm.quantity} onChange={(e) => setTxForm({ ...txForm, quantity: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
            </div>
            <input type="number" min="0" placeholder="Unit Cost (₹)" value={txForm.unit_cost} onChange={(e) => setTxForm({ ...txForm, unit_cost: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setTxModal(false)} className="px-4 py-2 border rounded-lg text-xs font-semibold">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-xs font-bold">{saving ? 'Saving...' : 'Record Movement'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
