# URGENT TAXIS — PERMANENT ADMIN CHANGE-LOCK RULES (AUTO-ENFORCED)

All changes requested over the last 4–5 days are **permanently locked** below. Any future edit across `/admin/**` or `/api/admin/**` MUST keep every rule intact and consistent across every matching screen:

## 1. 100% Field Persistence Contract
- Every form field in `PartnerBookingsPanel.tsx` (`emptyForm`, 129 keys) must exist and match across:
  - `GET` (`crm_upcoming` + `partner_booking_5050`)
  - `POST` (`partner_booking_5050`)
  - `PATCH` (`crm_upcoming` — including `booking_ref`, `referrer_name`, `referrer_phone`)
  - `PATCH` (`partner_booking_5050` — including `platform_ref`, `partner_name`, `partner_phone`, and row `value` label)
  - `openEdit` (auto-reload every saved field so nothing needs re-typing)
- Always run the automated field audit script before deploying changes to booking forms/APIs.

## 2. Edit Modals Never Close on Outside Click
- Add/Edit modals MUST NOT close on backdrop `onClick`. Only explicit `✕` or `Cancel` buttons may close them.

## 3. Large Top-Center Success / Failed Popup + Audit Diff History
- Every Save, Status update, Payment update, or Error MUST trigger a **large, high-contrast top-center popup** (`fixed top-6 left-1/2 -translate-x-1/2 z-[9999] w-[95vw] max-w-2xl`) displaying:
  - Action performed & Booking Ref
  - `KhataBook Synced` badge (when applicable)
  - Complete **`Old → New`** diff list of changed fields
  - Clear `OK / Close` button (15s auto-dismiss)
- Every `PATCH` logs `{ at, by, changes: [{ field, from, to }] }` into `edit_history[]`.
- Every mutation calls `router.refresh()` immediately so outer tables stay in sync without hard refresh.

## 4. Accurate Profit, Loss, Penalty & No-Show Math (Single Formula Everywhere)
- Identical across `partner-split/route.ts`, `PartnerBookingsPanel.tsx`, and `BookingsClient.tsx`:
  - **Cancelled:** profit = `₹0`; loss = active `our_side` cancellation penalty (`waived` = `₹0`).
  - **No-Show:** profit = `max(0, no_show_received − no_show_amount)`; loss = `max(0, no_show_amount − no_show_received)`.
  - **Active/Completed:** `driver-borne` penalties are **NOT** counted in company `Total Loss`. Only `shared` penalties + fare loss + no-show loss count as company loss.
- All 7 KPI cards on `All Bookings` and all KPI cards on `Partner Bookings` are clickable with exact drill-down breakdowns.

## 5. Exact Savaari Payout & Advance Refund Formulas
- **Payout:** `Final Vendor = Initial Vendor + Extra KM Amt` → `TDS 1% = round(Final Vendor × 0.01)` → `Eligible Payout = Final Vendor + Advance − Cash − Penalties − TDS` → `Net Link = Eligible − Min Bal Deduction − Razorpay ₹4`.
- **Advance Refund:** Track `Expected Days` (default `5`), `Original Source / UPI ID`, `Processed Date`, auto-calculated `Expected Credit Date`, `Credited Date`, and `Processing (Up to X Days)` status.

## 6. IST (`+05:30`) Timezone Safety on Cloudflare Edge
- Never pass naive `YYYY-MM-DDTHH:mm` strings directly to `new Date(...).toISOString()` on UTC servers; always attach `+05:30` explicitly.

## 7. Shared Admin UX Standards
- Real vehicle category inference (`inferVehicleCategory` + WebP category thumbnails).
- Front & Back fields for all two-sided KYC documents (Aadhaar, DL, RC, Passport, Voter ID).
- A-to-Z sorted state lists and Month/Year dropdowns (1950–2051) on all shared calendars.
- Searchable dropdowns for Drivers (with phone), Vehicles (with reg no. & model), Panels, Groups, Direct Persons, and Customers.
- Live instant search-as-you-type on `/admin/bookings`.

## 8. Permanently Protected Items
- Footer designer credit: `Designed by ` (400) + **`Mantsha Khan`** (700) on the same line.
- The 5 locked Invoice/Quotation files listed in `docs/CHANGE_CONTROL_LOCK.md`.

## 9. Local-First Verification & Batch Deploy Policy (LOCKED)
- Every change MUST be tested and demonstrated on the **local server (`http://localhost:3000`) first** — NEVER auto-deploy single small edits straight to production.
- Explain clearly how each change works (with voice summary / walkthrough when presenting locally).
- Accumulate **15–20 verified changes** locally, inspect all admin menus together, and deploy to Cloudflare production **in ONE batch release**.


## 8. Permanent KhataBook Double-Entry Sign Rule (LOCKED)
- **Booking Payment Link Payout (`PB-LINK-*`) received into a Party's bank/UPI account (e.g., `Mantsha`, `Zubair`, `Imran`, `Agam Chaudhary`):** ALWAYS **`direction: 'debit'`, `entry_type: 'udhar'`** (**Maine Diya / You Gave**) — the party holds company money owed back to Admin.
- **Customer / Admin money given directly to a Party:** ALWAYS **`direction: 'debit'`, `entry_type: 'udhar'`** (**You Gave / Maine Diya**).
- **Expenses paid by a Party (`EXP-*`) OR Driver payments made by a Party on behalf of Admin:** ALWAYS **`direction: 'credit'`, `entry_type: 'payment_made'`** (**Admin ko Mila / Party Paid**).
- **Cashbook Double-Count Protection:** Auto-synced `EXP-*` mirror rows MUST stay in **Party Ledger only** and MUST be excluded from **Cashbook & Accounts** balances (where `khata_expenses` already records the `OUT (Expense)` row).
- **Never auto-create duplicate parties** for `Zubair`, `Imran`, `Mantsha`, `Agam`, `Yunus`, `Abrar` — always match existing real-mobile parties first.

## 9. Permanent Voice Alarm Narration Rule (LOCKED)
- Every voice notification alarm MUST narrate **one booking at a time**.
- Every **Booking ID** MUST be spoken **digit-by-digit** (`1 4 2 1 0 1 2 2`), **NEVER** as a grouped number/count (e.g. never "one crore forty-two lakh...").
