# सचिव Sachiv — AI Statutory Compliance

Corporate secretarial compliance under the **Companies Act, 2013**, built for a Company Secretary rather than for a generic compliance team. It computes what each company owes the Registrar, when, and what it costs if it slips — and cites the provision behind every answer.

```bash
npm install
npm run seed        # three demo companies
npm run dev         # http://localhost:3459
```

Runs with no API key. Set `DEEPSEEK_API_KEY` in `.env` to turn on the model layer.

---

## What it does

**Statutory calendar.** Annual filings (AOC-4, MGT-7/7A, DPT-3, DIR-3 KYC, PAS-6, CRA-2, CSR-2) plus event-driven ones. Recording an event starts its clock: a director appointed raises DIR-12 in 30 days, a charge created raises CHG-1 in 30 with an outer limit of 120, a special resolution raises MGT-14 in 30. Annual due dates run from the actual AGM where one has been held, and from the last permissible AGM date where it has not — and the basis line says which.

**Applicability.** Ten threshold tests answered from the company's own figures with the figures substituted into the reason: whole-time KMP and CS (s.203, Rule 8/8A), secretarial audit (Rule 9), CSR (s.135), audit committee and NRC (Rule 6), independent and woman directors (Rules 4 and 3), internal audit (Rule 13), vigil mechanism (Rule 7), cost records (s.148), dematerialisation (Rules 9A/9B).

**Meeting compliance.** s.173 board meetings — four a year, 120-day gap, or the s.173(5) half-yearly relaxation for an OPC or small company. s.96 AGM window, including the fifteen-month ceiling. Clear-day notice under s.101(1) and s.173(3) with the shorter-notice consent tests. Quorum under s.174 and s.103. Minutes under s.118.

**Penalty exposure.** The s.403 additional fee and the section-specific penalty, computed and reported separately, because paying the fee does not extinguish the penalty. Charges are priced off their own ladder — 30 days at normal fee, 60 days at 6× (3× for a small company or OPC), 120 days at 6× plus an ad valorem fee on the amount secured, and beyond that not registrable at all.

**Registers.** Sixteen statutory registers with the provision, the condition on which each applies, and the specific penalty where the Act sets one heavier than s.450.

**AI advisor and drafting.** Grounded Q&A over the computed file, and six secretarial documents — board notice, resolution, AGM notice, minutes, compliance status letter, condonation brief.

---

## The trust model

Every date, threshold and rupee figure is computed by deterministic TypeScript in `lib/companies-act/`, covered by **115 tests**. The model never computes anything. It is handed the finished company file and instructed to repeat the figures exactly, cite provisions in the form the file uses, and say what needs checking rather than assume it.

With no key configured, the advisor answers from a rule-engine intent router and the drafting templates emit complete documents. The offline path is not a stub — it quotes the same numbers.

Three deliberate refusals to guess:

- **Rule 9B dematerialisation** has had its compliance date extended more than once, so the requirement is flagged and the date is left to be confirmed against the current notification.
- **Cost audit** per-product turnover cannot be derived from company-level figures, so that limb is surfaced as an explicit manual check.
- **MSME-1** turns on the payables ageing, not on a size threshold. Where that fact is not recorded, the engine raises a low-severity duty to check it rather than a filing that may not apply.

---

## Layout

```
lib/companies-act/    the statute, as pure functions
  dates.ts            UTC date maths; month-end clamping, clear days
  classification.ts   s.2(85) small company, s.173(5), s.96
  applicability.ts    the ten threshold tests
  forms.ts            27 e-forms with fee regimes
  annual-calendar.ts  the annual obligations for one company and one FY
  event-obligations.ts  event → filings, and the outer limits
  meetings.ts         s.173, s.96, s.101, s.103, s.174, s.118
  penalties.ts        s.403 fees, charge ladder, section penalties
  registers.ts        16 statutory registers
lib/compliance.ts     obligations × filings → status, findings, health score
lib/ai/               grounded advisor and drafting over the computed file
app/                  Next 15 App Router, SQLite via better-sqlite3
```

## Commands

| | |
|---|---|
| `npm run dev` | dev server on 3459 |
| `npm test` | 115 statutory tests |
| `npm run check` | typecheck |
| `npm run verify` | check + test + build |
| `npm run seed:reset` | reload demo data |
| `npx tsx scripts/verify-engine.mts [YYYY-MM-DD]` | print the engine's view of every company at a date |

## Health score

Starts at 100 and deducts the severity weight of each overdue obligation (critical 12, high 7, medium 3, low 1) and each adverse finding (critical 8, high 4, medium 1). The deductions are the items on screen, so it can be reconstructed by hand.

---

**Verify before you rely.** Thresholds, fee tables and compliance dates move by notification. Each rule names its provision so it can be checked against the current MCA position.
