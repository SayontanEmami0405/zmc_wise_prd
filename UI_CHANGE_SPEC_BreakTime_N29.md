# OEE Fiori app (`zmc_wise_prd`) – UI change request: Break Time + N+29

Repo: https://github.com/SayontanEmami0405/zmc_wise_prd  
Files: `webapp/view/MainView.view.xml`, `webapp/controller/MainView.controller.js`, `webapp/i18n/i18n.properties`  
OData service: `ZPP_MB31_POSTEXT_SRV` on EDS (dev, client 900). Backend is already done and transported in **EDSK9B0ESP**.

---

## 1. Business change (what the user asked for)

1. **Break Time becomes a user-entered, optional field** (one of the losses), instead of the read-only "Length of Break" (`PADAUR`) that is deducted automatically today.
2. Break Time is **optional**: blank or 0 up to the limit.
3. **Limit per Plant + Machine + Production Date + Shift: 30 min (3-shift plant) / 45 min (2-shift plant).** The limit is cumulative over *all* entries (all orders) of the same machine/date/shift.
4. **Mother / child (Priority of Other Line):** both machines share **one** break time and **one** limit (30/45). Break time must **not** be entered on both the mother and the child row.
5. Operating Time = Loading Time − Total Loss − Break Time. If no loss and no break is entered, Operating Time = Loading Time (no automatic break deduction any more).
6. Changeover logic: unchanged.
7. **New Qty Multiple option N+29:** quantity used for OEE = `MENGE + 29` (existing `(1+1)` = `MENGE × 2` stays).

---

## 2. Backend contract (already live)

### 2.1 New property `ZbreakTime`
`Edm.Decimal`, Precision 5, Scale 2 (OData V2 returns it as a **string**, e.g. `"12.50"`), on both:
- `OrderheaderSet` (the deep-create payload and the GET of saved rows) – the value the user entered
- `RowSet` – see 2.2

### 2.2 `RowSet` changes (GET)
| Property | Meaning now |
|---|---|
| `ZbreakTime` | **Break time already booked** (in the database) for this plant + production date + shift, summed over **all orders** of the machine **and its mother/child partner**. It includes the rows of the order currently being edited. Needs filters `Werks`, `Budat`, `Kaptprog` (and `Aufnr`) to be filled, otherwise it is 0. |
| `ShiftTime` | Remaining minutes, now **already reduced by the break time booked on this machine**, in the same way it is reduced by booked losses. |
| `Padauer` | Still returned (old automatic break from capacity). **Do not use it any more.** |

### 2.3 Server-side validation (authoritative)
`CREATE_DEEP_ENTITY` rejects the save with a business error when
- cumulative break time of the machine group for plant/date/shift > 30 (3-shift) or 45 (2-shift), or
- break time is already booked on the partner machine (mother/child).

Show the error text returned by the service (existing `_readODataErrorMessage`). Example texts:
- `Emami Msg ! Break time 52 min exceeds the limit of 45 min for machine <ARBPL> on <date> shift <A>.`
- `Emami Msg ! Break time already captured against machine <ARBPL> (mother/child machines share one break time).`

### 2.4 Limit value in the UI
Server does not send the limit. Use **30 if `ShiftDuration` (inputModel `/shiftDuration`) = 480, else 45** (720). Server check is the final word.

### 2.5 `QuanMul` values
`""` = normal, `"X"` = (1+1) (×2), **`"Y"` = N+29 (+29)**.

---

## 3. Changes in the app

### 3.1 New "Break Time (MIN)" input (desktop table + mobile card)
- **View** `MainView.view.xml`: add a column (next to / replacing column 8 "Length of Break", lines ~258-269). Input bound to `tableModel>ZBREAK_TIME`, `type="Number"`, right aligned, **editable** with the same condition as the other loss inputs (`!isSubmitted && editable && !timeWindowExpired`), **not required**.
- **Mobile card**: in `_getMobileDetailDialog` (around line 3490-3496) add `_createMobileField(this.getText("breakTime"), "ZBREAK_TIME", {...editable, Number...})`; the view-only logic in `_setMobileDialogViewOnly` must include it.
- **i18n**: `breakTime=Break Time (MIN)`.
- **Remove the old read-only "Length of Break" column / field** (`PADAUR`) on desktop (lines ~258-269) and mobile (view line ~533, controller line ~3493). It no longer drives anything.
- Default value for a new row: `ZBREAK_TIME: ""` (add to the row template at `_getAutoFetchedDefaults` ~1148 and wherever rows are created).

### 3.2 Do **not** add break time into `ZTOT_DT`
`onShutdownComponentLiveChange` (line ~3104) and `onShutdownComponentChange` (~2924) keep summing **only the six losses** (equipment breakdown, utility failure, cutting blade, changeover, fill/bulk, PM stock). The report subtracts `ZBREAK_TIME` separately; adding it to `ZTOT_DT` would count it twice.

### 3.3 Payload (`_buildSubmissionRows`, ~1077-1111)
```js
"ZbreakTime": String(parseFloat(row.ZBREAK_TIME) || 0),
"Padauer": 0,                       // was parseInt(row.PADAUR || 0, 10)  -> stop the automatic break
"ZplTdt": String(parseFloat(row.ZBREAK_TIME) || 0),  // was row.ZTOT_PLANNED_DT (= PADAUR). see 6.2
```

### 3.4 Read-back of saved rows
- `_loadDisplayDataForCurrentInput` (~3833-3840) and `_loadDisplayDataFromRowSetFallback` (~4015-4023): `row.ZBREAK_TIME = String(parseFloat(hdr.ZbreakTime || 0) || "")` (show blank when 0).
- Where `RowSet` data is applied to a new row (~2381-2384, next to `PADAUR`/`ShiftTime`): store `row.ZBREAK_BOOKED = parseFloat(oBackendRow.ZbreakTime || 0)` (group total already in the DB). Do **not** put it in `ZBREAK_TIME`.
- `ZTOT_PLANNED_DT`: set it from the break time (`row.ZTOT_PLANNED_DT = row.ZBREAK_TIME`) at ~3077-3084, ~3839 and ~4022 (see 6.2).

### 3.5 Calculations: replace `PADAUR` by the entered break
Everywhere `nBreak = this._toNumberSafe(oRow.PADAUR)` is used, use `this._toNumberSafe(oRow.ZBREAK_TIME)` and **always** deduct it (remove the "only on full shift" conditions):
| Function | Line | Change |
|---|---|---|
| `_getPriorityLimit` | ~2690-2703 | return `nShiftTime` (no break / `bFullShift` logic) |
| `_validateRowTimes` / priority checks | ~2727-2779, ~2958 | max = ShiftTime − priority − losses − break |
| `_calculateOEE` | ~2781-2817 | `nOperatingTime = nLoadtime - nShutdown - nBreak` with the entered break |
| `_calculateOverallOEE` | ~2825-2859 | same |
| `onFinalSubmit` – "Operating time Qty exceeds" check | ~4146-4178 | delete the block that subtracts `PADAUR` only if `ShiftTime === ShiftDuration` / mother >50%; subtract the entered break instead |
| `onFinalSubmit` – mother/child check | ~4180-4235 | remove `mBreakToChild` and the `nAllowedMins - PADAUR` deduction |

`ShiftTime` from `RowSet` is already net of break **booked in the DB**; for a value typed in this session subtract it exactly like the losses are subtracted.

### 3.6 Client-side validation for Break Time (before save, on `change` of the field and in `onFinalSubmit`)
Skip when the field is blank/0.
1. Must be a number ≥ 0 (`Edm.Decimal(5,2)`: max 2 decimals).
2. `limit = (ShiftDuration === 480) ? 30 : 45`.
3. Group = this row's `ARBPL` plus its `PRIORITY` (child) and any row whose `PRIORITY` equals this `ARBPL` (mother).
4. `total = ZBREAK_BOOKED (from RowSet) − (this row's previously saved ZbreakTime, if the row is being changed) + sum of ZBREAK_TIME of all rows of the group in the current table`.
5. `total > limit` → `MessageBox.error("Break time (" + total + " min) exceeds the limit of " + limit + " min for machine " + ARBPL)` and block submit; set the input `ValueState.Error`.
6. Break time on **more than one machine of the group** (mother and child both > 0, in the table or already booked) → error "Break time can be entered only once for mother/child machines."
7. Keep the server error display as the fallback.

### 3.7 N+29 option in "Qty Multiple"
- **View** `MainView.view.xml` ~425 and **controller** `_createMobileQtyMultipleField` ~3426: add `core:Item key="(N+29)" text="(N+29)"` next to `(1+1)`.
- `_getEffectiveQty` (~1364-1366):
```js
if (oRow.QUAN_MUL === "(1+1)")  return nQty * 2;
if (oRow.QUAN_MUL === "(N+29)") return nQty + 29;
return nQty;
```
- Payload (~1066-1088): keep the current "any row sets it → every row sends it" rule, now for both options: `(1+1)` → `"X"`, `(N+29)` → `"Y"`. If rows mix both options, block with an error ("Select either (1+1) or (N+29), not both").
- Read-back (~3833 and ~4015): `"X"` → `"(1+1)"`, `"Y"` → `"(N+29)"`, else `""`.
- `onQtyMultipleChange` (~3027): no other change; it only recalculates OEE through `_getEffectiveQty`.
- i18n: no new key needed unless the item texts are translated.

---

## 4. Acceptance tests (dev system, client 900)
1. New row, no loss, no break → Operating Time = Loading Time, no error, `ZbreakTime = 0` saved.
2. Break 30 on a 3-shift plant → saved. Second entry (another order, same machine/date/shift) with 5 → error (35 > 30).
3. Break 45 on a 2-shift plant → saved; 46 → error.
4. Mother with Priority of Other Line = child: break 10 on mother, then 5 on child → error (only once). Break 20 on mother, then change mother to 31 on a 3-shift → error.
5. Re-open a saved row (Change) and re-save the same break → no false "exceeds" error (previous value excluded).
6. Operating Time on screen = ShiftTime − priority − six losses − break; no automatic PADAUR deduction.
7. Qty Multiple `(1+1)` → qty ×2; `(N+29)` → qty + 29 in OEE and in the "Operating time Qty exceeds" check; saved `QuanMul` = `X` / `Y`; reload shows the same option.
8. Day / Shift / Month OEE report (`ZPP_OEE_DAY_REPORT`) shows the saved break deducted from Operating Time; Calc Qty uses +29 for `Y`.

## 5. Not in this change
Process Order reversal (movement type 102) check – on hold.

## 6. Open points for the functional owner (record only)
1. Break limit is derived from `ShiftDuration` (480/720). Confirm this matches the 3-shift (30) / 2-shift (45) definition for every plant.
2. `ZPL_TDT` ("Total Planned Down Time") was filled with `PADAUR` and is only **displayed** in the report (no calculation). Proposal: fill it with the entered break time. Confirm, or send 0.
3. Old records keep their automatic `PADAUER` break in the report; new records have `PADAUER = 0`.

---

## 7. Backend Q&A (answered 2026-11-30, before implementation)

1. **Aufnr for a new/unsaved order** — not needed. The break-time total comes from `Werks`, `Budat`, `Kaptprog` filters only; `RowSet.ZbreakTime` returns the group total with or without `Aufnr`. Recommendation followed: send the real process order number once it exists.
2. **Error format** — same as the app's existing errors (HTTP 400, `error.message.value`); `_readODataErrorMessage` works unchanged, no new handling needed.
3. **Environment** — live on dev only (EDS, client 900), transport `EDSK9B0ESP` not yet released to QA/Prod. Testing is dev-only until that moves.
4. **Test data** — UN13 / UN02 / UN10 / UB01 are 3-shift (limit 30 min); any other plant is 2-shift (limit 45 min). Known mother/child pair for testing: Plant UN13, 2026-09-21, shift SF-C, mother `FILBO07` (order `000200088228`), child `MIXCR01` (order `000200088230`).
5. **Rounding** — server rounds to 2 decimals (half-up) before comparing to the limit (e.g. `30.126` → `30.13`, which then fails a 30-min limit). Client rounds the same way before validating, to match.
6. **`ZPL_TDT`** — confirmed display-only in the report, no calculation depends on it. Safe to fill with the entered break time.

---

## 8. Implementation status — DONE (2026-11-30)

Implemented in this repo against `main` (local only, not yet committed/pushed):
`webapp/view/MainView.view.xml`, `webapp/controller/MainView.controller.js`, `webapp/i18n/i18n.properties`.

### Break Time (section 1, items 1–6 / section 3)
- Desktop column, mobile card, and mobile detail dialog: old read-only "Length of Break" (`PADAUR`) replaced with an editable, optional "Break Time (MIN)" field bound to `ZBREAK_TIME` (`i18n>breakTime` added, `i18n>lengthOfBreak` removed).
- New `onBreakTimeChange` handler + `_validateBreakTime` / `_getBreakTimeLimit` / `_getBreakTimeGroupArbpls` / `_round2` helpers: cumulative 30/45-min check (limit from `ShiftDuration` 480→30 / else→45), grouping mother + child machine together, blocking a second break entry on the partner machine, rounding to 2 decimals before comparing. Runs on field change and again at submit/save (desktop final submit, draft save, and mobile single-card save); server validation stays the final authority, with its error text shown as-is via the existing `_readODataErrorMessage`.
- Operating Time formula updated everywhere (`_calculateOEE`, `_calculateOverallOEE`, final-submit Operating-Time-Qty check) to `Loading Time − Priority − Losses − Break`, unconditionally — removed the old "deduct only on full shift / mother >50%" logic (`_getPriorityLimit` simplified, `mBreakToChild` removed from the mother/child check in `onFinalSubmit`).
- Payload (`_buildSubmissionRows`): added `"ZbreakTime"`, changed `"Padauer"` to always send `0`, changed `"ZplTdt"` to send the entered break time (per section 6 point 2 / section 7 point 6 above).
- Read-back (`_loadDisplayDataForCurrentInput`, `_loadDisplayDataFromRowSetFallback`, `onResourceValueHelp`): `ZBREAK_TIME` populated from backend `ZbreakTime`; `ZBREAK_BOOKED` (group total already in DB) and `ZBREAK_TIME_ORIG` (this row's previously saved value, for re-edit) stored separately for the cumulative check.
- Changeover Time (`ZCHANGEOVER_DT`) — untouched, as required.

### N+29 Qty Multiple (section 1 item 7 / section 3.7)
- New `(N+29)` option added next to `(1+1)` (desktop dropdown, mobile dropdown).
- `_getEffectiveQty`: `(1+1)` → qty ×2 (unchanged), `(N+29)` → qty + 29.
- Payload sends `QuanMul = "X"` for `(1+1)`, `"Y"` for `(N+29)`; read-back maps both back correctly.
- New `_checkQuanMulMix` guard blocks saving when rows mix `(1+1)` and `(N+29)` in the same submission (desktop save, final submit, mobile card save).

### Not in scope (unchanged)
- Process Order reversal / Movement Type 102 (section 5) — still on hold, backend-only, nothing done here.

### Verified
- `node --check` on the controller: clean.
- XML well-formed check on the view: clean.
- Not yet run against the live dev system (client 900) — pending BAS/browser testing against the acceptance tests in section 4, including the UN13/FILBO07/MIXCR01 test data from section 7 point 4.
- Not yet committed to git.
