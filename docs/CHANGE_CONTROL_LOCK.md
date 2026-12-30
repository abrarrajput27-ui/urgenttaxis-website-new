# URGENT TAXIS — PERMANENT PROJECT CHANGE-CONTROL LOCK

**Effective immediately across all future development, bug fixes, integrations, audits, and deployments.**

## 1. Strict Change Scope
- Modify ONLY the specific feature, file, module, or functionality explicitly requested by the user.
- Do NOT modify unrequested files, modules, features, or workflows.
- Do NOT perform unsolicited redesigns, refactoring, replacement, or restructuring.
- If a requested change requires touching an additional file, explain why before modifying it.

## 2. Old Work Must Remain Unchanged
- Preserve all existing working UI, code, APIs, business logic, calculations, integrations, permissions, and workflows.
- Enhance existing implementations rather than rebuilding from scratch.
- Ensure zero regression in existing features during development and live deployment.

## 3. Permanent Data Protection
- Preserve all existing database records, customer data, parties, ledger entries, balances, invoices, bookings, payments, audit logs, and historical transactions.
- Never `UPDATE`, `DELETE`, `TRUNCATE`, `RESET`, `REPLACE`, or `OVERWRITE` existing records unless the user explicitly authorizes that exact record and change.
- All new migrations must be additive, backward-compatible, and idempotent.
- Never execute destructive migrations on production data. Backup and obtain explicit user approval before any data migration.

## 4. Deployment Safety Lock
- Identify exact changed files and DB changes before every production deployment.
- Never accidentally include unrequested modules or files in a production release.
- Preserve existing production environment variables, secrets, routes, settings, and integrations.
- Never overwrite production data with local/test data.
- Run post-deployment regression verification.

## 5. No Repeated Work
- Inspect existing implementations before every task.
- Reuse existing code; never create duplicate components, APIs, DB tables, or migrations.
- Preserve previously completed and approved work in all future tasks.

## 6. Change Approval Rule
Stop, explain exact impact, and obtain explicit user approval before:
- Modifying existing working functionality;
- Editing or deleting existing data;
- Making breaking database structure changes;
- Modifying Invoice/Quotation layouts;
- Replacing any existing integration.

*User silence is never approval.*

## 7. Mandatory Before/After Verification Report
Every task report must include:
1. Exact change requested by user.
2. Files modified.
3. Existing files kept untouched.
4. Old functionality preservation status.
5. Database record integrity status.
6. Existing regression test results.
7. New functionality test results.
8. Post-deployment verification status (when deployed).

## 8. Project-Wide Locked Files (DO NOT MODIFY WITHOUT EXPLICIT APPROVAL)
- `frontend/app/admin/invoices/InvoicesClient.tsx`
- `frontend/app/api/admin/invoices/route.ts`
- `frontend/components/billing/OfficialUrgentTaxisDocument.tsx`
- `frontend/app/admin/invoices/[id]/page.tsx`
- `frontend/app/(public)/booking-confirmation/[reference]/invoice/page.tsx`

## Final Non-Negotiable Rule
**ONLY MAKE THE CHANGES THE USER EXPLICITLY REQUESTS. PRESERVE ALL EXISTING WORKING FEATURES AND HISTORICAL DATA. NO UNAUTHORIZED MODIFICATION, DELETION, REPLACEMENT, RESET, OR REBUILD — DURING DEVELOPMENT OR LIVE DEPLOYMENT.**

---

## 11. PERMANENT FARE MANAGEMENT & LIVE SURGE LOCK
- **Single Source of Truth:** Admin Fare Management (`/admin/fare-management` → `frontend/lib/pricing/config-store.ts` + `frontend/lib/pricing/demand-surge.ts` + `frontend/app/api/public/calculate-fare/route.ts` + `frontend/app/api/public/book/route.ts`) is **permanently locked**.
- **Exact Admin Mirror:** Whatever surge %, vehicle rate, festival rule, GST %, or advance/balance policy is saved & published in Admin Fare Management **MUST** reflect immediately on the live website search & booking APIs.
- **No Silent Overrides:** Never add hardcoded surge caps (such as forcing `> 40%` back down) or bypass `loadCentralFareState()`.
- **Timestamp Precedence:** `loadCentralFareState()` must always compare `updatedAt` between `public.fare_configurations` and `public.crm_master_options` (`central_fare_config_store`) and serve the newest persisted active config across all Cloudflare Worker isolates.
