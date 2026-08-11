/**
 * Demo seed. Four companies chosen so that every branch of the rule engine has something
 * to show: a small private company, an unlisted public company that crosses most of the
 * Rule 6 / Rule 9 thresholds, a One Person Company that is exempt from the AGM (this engine
 * covers Companies Act 2013 entities only — an LLP or a foreign-style LLC is a different Act
 * entirely and out of scope; OPC is the nearest domestic single-member analogue), and a
 * micro-enterprise private company so the MSME-1 filing shows up on a small company too, not
 * only on the large public one.
 *
 *   npm run seed          — insert only if the database is empty
 *   npm run seed:reset    — wipe and re-insert
 */

import { db, ensureDatabaseInitialized } from "@/lib/db";
import { CRORE, LAKH } from "@/lib/companies-act/classification";
import { normalFilingFeeInr } from "@/lib/companies-act/forms";
import { REGISTER_CATALOGUE } from "@/lib/companies-act/registers";
import {
  createCompany,
  createDirector,
  createEvent,
  createKmp,
  createMeeting,
  getCompanyContext,
  listCompanies,
  upsertFiling,
  upsertRegister
} from "@/lib/repository";
import type { CompanyInput } from "@/lib/repository";
import type { Director } from "@/lib/types";

const reset = process.argv.includes("--reset");

ensureDatabaseInitialized();

if (reset) {
  db.exec("DELETE FROM audit_log; DELETE FROM registers; DELETE FROM filings; DELETE FROM statutory_events; DELETE FROM meetings; DELETE FROM kmp; DELETE FROM directors; DELETE FROM companies;");
  console.log("Cleared existing data.");
}

if (listCompanies().length) {
  console.log("Database already seeded. Use `npm run seed:reset` to reload.");
  process.exit(0);
}

const base: Omit<CompanyInput, "cin" | "name" | "companyClass" | "incorporationDate"> = {
  category: "company-limited-by-shares",
  listingStatus: "unlisted",
  isSection8: false,
  isNidhi: false,
  isGovernmentCompany: false,
  isHoldingCompany: false,
  isSubsidiaryCompany: false,
  financialYearEnd: "03-31",
  registeredOfficeState: "Maharashtra",
  registeredOfficeCity: "Mumbai",
  paidUpCapitalInr: 0,
  turnoverInr: 0,
  netWorthInr: 0,
  netProfitInr: 0,
  outstandingLoansDebenturesDepositsInr: 0,
  bankBorrowingsInr: 0,
  outstandingDepositsInr: 0,
  numberOfMembers: 2,
  acceptsPublicDeposits: false,
  costRecordsSector: "none",
  hasMsmeDuesBeyond45Days: false
};

/* ------------------------------------------------------------------ */
/* 1. Small private company — the bread-and-butter client.             */
/* ------------------------------------------------------------------ */

const meridian = createCompany({
  ...base,
  cin: "U45200MH2019PTC324118",
  name: "Meridian Infratech Private Limited",
  companyClass: "private",
  incorporationDate: "2019-04-15",
  paidUpCapitalInr: 1.5 * CRORE,
  turnoverInr: 22 * CRORE,
  netWorthInr: 6 * CRORE,
  netProfitInr: 1.8 * CRORE,
  numberOfMembers: 4,
  registeredOfficeCity: "Pune"
});

/** Board and KMP fixtures share these defaults; only the distinguishing fields are given per person. */
function addDirector(
  companyId: string,
  d: { din: string; name: string; designation: Director["designation"]; appointmentDate: string; isWoman?: boolean }
) {
  return createDirector({
    companyId,
    din: d.din,
    name: d.name,
    designation: d.designation,
    appointmentDate: d.appointmentDate,
    cessationDate: null,
    isWoman: d.isWoman ?? false,
    isResidentInIndia: true,
    dscExpiryDate: "2027-01-31",
    lastKycFinancialYearEnd: "2026-03-31"
  });
}

for (const d of [
  { din: "07412233", name: "Rohan Deshmukh", designation: "managing-director" as const, appointmentDate: "2019-04-15" },
  { din: "08123344", name: "Kavita Nair", designation: "director" as const, appointmentDate: "2019-04-15", isWoman: true },
  { din: "09553311", name: "Imran Qureshi", designation: "director" as const, appointmentDate: "2026-06-01" }
]) {
  addDirector(meridian.id, d);
}

// Four board meetings in 2025, then two in 2026 so far.
for (const [i, date] of ["2025-02-12", "2025-05-28", "2025-08-20", "2025-11-25", "2026-02-18", "2026-05-30"].entries()) {
  createMeeting({
    companyId: meridian.id,
    meetingType: "board",
    meetingDate: date,
    noticeDate: new Date(new Date(date).getTime() - 9 * 86_400_000).toISOString().slice(0, 10),
    attendeeCount: 2,
    boardStrengthOnDate: 2,
    independentDirectorsPresent: 0,
    shorterNoticeConsentCount: null,
    isAdjourned: false,
    minutesEnteredDate: new Date(new Date(date).getTime() + 14 * 86_400_000).toISOString().slice(0, 10),
    agenda: i === 0 ? "MBP-1 and DIR-8 disclosures; approval of quarterly accounts" : "Quarterly business review",
    notes: ""
  });
}

createMeeting({
  companyId: meridian.id,
  meetingType: "agm",
  meetingDate: "2025-09-20",
  noticeDate: "2025-08-28",
  attendeeCount: 4,
  boardStrengthOnDate: 2,
  independentDirectorsPresent: 0,
  shorterNoticeConsentCount: null,
  isAdjourned: false,
  minutesEnteredDate: "2025-10-10",
  agenda: "Adoption of accounts for FY 2024-25; ratification of auditor",
  notes: ""
});

const meridianFee = normalFilingFeeInr(meridian.paidUpCapitalInr);

// Annual filings for FY 2024-25 — done properly.
upsertFiling({
  companyId: meridian.id,
  obligationId: null,
  formCode: "AOC-4",
  financialYearEnd: "2025-03-31",
  eventId: null,
  dueDate: "2025-10-20",
  filedDate: "2025-10-14",
  srn: "AA1234567",
  status: "filed",
  normalFeeInr: meridianFee,
  notes: ""
});
upsertFiling({
  companyId: meridian.id,
  obligationId: null,
  formCode: "MGT-7A",
  financialYearEnd: "2025-03-31",
  eventId: null,
  dueDate: "2025-11-19",
  filedDate: "2025-11-11",
  srn: "AA1234988",
  status: "filed",
  normalFeeInr: meridianFee,
  notes: ""
});
upsertFiling({
  companyId: meridian.id,
  obligationId: null,
  formCode: "DPT-3",
  financialYearEnd: "2026-03-31",
  eventId: null,
  dueDate: "2026-06-30",
  filedDate: "2026-06-24",
  srn: "AA1301122",
  status: "filed",
  normalFeeInr: meridianFee,
  notes: "Nil deposits; exempted receipts from directors reported."
});

// Two live events that are now overdue — the reason this company needs attention.
createEvent({
  companyId: meridian.id,
  eventType: "director-appointed",
  eventDate: "2026-06-01",
  description: "Mr Imran Qureshi appointed as an additional director under s.161(1)",
  referenceId: "09553311",
  amountInr: null
});
createEvent({
  companyId: meridian.id,
  eventType: "charge-created",
  eventDate: "2026-05-20",
  description: "Term loan of ₹8 crore from Union Bank of India secured by a first charge on plant and machinery",
  referenceId: "CHG/2026/01",
  amountInr: 8 * CRORE
});

for (const definition of REGISTER_CATALOGUE) {
  upsertRegister({
    companyId: meridian.id,
    registerCode: definition.code,
    // MBP-4 deliberately left unmaintained so the register finding has something to show.
    isMaintained: definition.code !== "MBP-4",
    lastUpdatedDate: definition.code === "MBP-4" ? null : "2026-04-15",
    keptAt: "Registered office",
    notes: ""
  });
}

/* ------------------------------------------------------------------ */
/* 2. Unlisted public company — crosses most governance thresholds.    */
/* ------------------------------------------------------------------ */

const sundara = createCompany({
  ...base,
  cin: "U24100MH2011PLC219884",
  name: "Sundara Chemicals Limited",
  companyClass: "public",
  incorporationDate: "2011-07-04",
  paidUpCapitalInr: 62 * CRORE,
  turnoverInr: 310 * CRORE,
  netWorthInr: 180 * CRORE,
  netProfitInr: 14 * CRORE,
  outstandingLoansDebenturesDepositsInr: 90 * CRORE,
  bankBorrowingsInr: 120 * CRORE,
  outstandingDepositsInr: 0,
  numberOfMembers: 1240,
  isHoldingCompany: true,
  costRecordsSector: "non-regulated",
  hasMsmeDuesBeyond45Days: true,
  registeredOfficeCity: "Navi Mumbai"
});

// A board of eight, matching the strength recorded against every board meeting below:
// three independent directors and one woman director, as Rule 4 and Rule 3 require here.
for (const d of [
  { din: "01120044", name: "Anand Sundaram", designation: "managing-director" as const, appointmentDate: "2011-07-04" },
  { din: "01120051", name: "Vikram Sundaram", designation: "whole-time-director" as const, appointmentDate: "2013-04-01" },
  { din: "02233117", name: "Meera Iyer", designation: "director" as const, appointmentDate: "2016-08-11", isWoman: true },
  { din: "02233118", name: "Prakash Rane", designation: "director" as const, appointmentDate: "2016-08-11" },
  { din: "03344220", name: "Sunil Bhatt", designation: "nominee-director" as const, appointmentDate: "2019-01-20" },
  { din: "05566331", name: "Justice (Retd) R Menon", designation: "independent-director" as const, appointmentDate: "2021-09-30" },
  { din: "05566332", name: "Latha Krishnan", designation: "independent-director" as const, appointmentDate: "2021-09-30", isWoman: true },
  { din: "05566333", name: "Deepak Shah", designation: "independent-director" as const, appointmentDate: "2023-09-28" }
]) {
  addDirector(sundara.id, d);
}

// s.203 applies at ₹62 crore paid-up capital, so the full KMP set is in place.
for (const k of [
  { name: "Anand Sundaram", role: "managing-director" as const, appointmentDate: "2011-07-04", membershipNumber: null },
  { name: "Nikhil Barve", role: "company-secretary" as const, appointmentDate: "2018-06-01", membershipNumber: "ACS 28914" },
  { name: "Shalini Gupta", role: "cfo" as const, appointmentDate: "2020-02-17", membershipNumber: null }
]) {
  createKmp({ companyId: sundara.id, cessationDate: null, ...k });
}

for (const [i, date] of ["2025-02-05", "2025-05-15", "2025-08-12", "2025-11-18", "2026-02-10", "2026-06-25"].entries()) {
  createMeeting({
    companyId: sundara.id,
    meetingType: "board",
    meetingDate: date,
    noticeDate: new Date(new Date(date).getTime() - 10 * 86_400_000).toISOString().slice(0, 10),
    attendeeCount: 5,
    boardStrengthOnDate: 8,
    independentDirectorsPresent: 2,
    shorterNoticeConsentCount: null,
    isAdjourned: false,
    minutesEnteredDate: new Date(new Date(date).getTime() + (i === 5 ? 45 : 18) * 86_400_000).toISOString().slice(0, 10),
    agenda: "Quarterly results, related party transactions, audit committee report",
    notes: ""
  });
}

createMeeting({
  companyId: sundara.id,
  meetingType: "agm",
  meetingDate: "2025-09-26",
  noticeDate: "2025-09-03",
  attendeeCount: 22,
  boardStrengthOnDate: 8,
  independentDirectorsPresent: 3,
  shorterNoticeConsentCount: null,
  isAdjourned: false,
  minutesEnteredDate: "2025-10-18",
  agenda: "Adoption of accounts, appointment of statutory auditor for five years, re-appointment of directors",
  notes: ""
});

const sundaraFee = normalFilingFeeInr(sundara.paidUpCapitalInr);

// FY 2024-25 annual filings — AOC-4 went in late, which the exposure engine will price.
upsertFiling({
  companyId: sundara.id,
  obligationId: null,
  formCode: "AOC-4",
  financialYearEnd: "2025-03-31",
  eventId: null,
  dueDate: "2025-10-26",
  filedDate: "2025-12-04",
  srn: "AB7788110",
  status: "filed",
  normalFeeInr: sundaraFee,
  notes: "Delay caused by a late consolidation of the subsidiary accounts."
});
upsertFiling({
  companyId: sundara.id,
  obligationId: null,
  formCode: "MGT-7",
  financialYearEnd: "2025-03-31",
  eventId: null,
  dueDate: "2025-11-25",
  filedDate: "2025-11-21",
  srn: "AB7790455",
  status: "filed",
  normalFeeInr: sundaraFee,
  notes: ""
});
upsertFiling({
  companyId: sundara.id,
  obligationId: null,
  formCode: "AOC-4 CFS",
  financialYearEnd: "2025-03-31",
  eventId: null,
  dueDate: "2025-10-26",
  filedDate: "2025-12-04",
  srn: "AB7788254",
  status: "filed",
  normalFeeInr: sundaraFee,
  notes: ""
});

createEvent({
  companyId: sundara.id,
  eventType: "auditor-appointed",
  eventDate: "2025-09-26",
  description: "M/s Kulkarni & Associates, Chartered Accountants, appointed for five years from FY 2025-26",
  referenceId: "FRN 104512W",
  amountInr: null
});
createEvent({
  companyId: sundara.id,
  eventType: "special-resolution-passed",
  eventDate: "2026-07-14",
  description: "Special resolution under s.180(1)(c) increasing borrowing powers to ₹500 crore",
  referenceId: "EGM/2026/01",
  amountInr: null
});
createEvent({
  companyId: sundara.id,
  eventType: "share-allotment",
  eventDate: "2026-07-02",
  description: "Preferential allotment of 12,00,000 equity shares of ₹10 each at a premium of ₹90",
  referenceId: "ALLOT/2026/02",
  amountInr: 12 * CRORE
});

for (const definition of REGISTER_CATALOGUE) {
  upsertRegister({
    companyId: sundara.id,
    registerCode: definition.code,
    isMaintained: definition.code !== "BEN-3",
    lastUpdatedDate: definition.code === "BEN-3" ? null : "2026-06-30",
    keptAt: "Registered office",
    notes: ""
  });
}

/* ------------------------------------------------------------------ */
/* 3. One Person Company — no AGM, 180-day AOC-4.                      */
/* ------------------------------------------------------------------ */

const aarna = createCompany({
  ...base,
  cin: "U74110MH2024OPC401229",
  name: "Aarna Design (OPC) Private Limited",
  companyClass: "opc",
  incorporationDate: "2024-08-12",
  paidUpCapitalInr: 10 * LAKH,
  turnoverInr: 85 * LAKH,
  netWorthInr: 22 * LAKH,
  netProfitInr: 9 * LAKH,
  numberOfMembers: 1,
  registeredOfficeCity: "Thane"
});

// An OPC needs a minimum of one director; this one has two, so s.173 still applies to it.
for (const d of [
  { din: "08877665", name: "Aarna Kulkarni", designation: "director" as const, appointmentDate: "2024-08-12", isWoman: true },
  { din: "08877670", name: "Sameer Kulkarni", designation: "director" as const, appointmentDate: "2024-08-12" }
]) {
  addDirector(aarna.id, d);
}

for (const date of ["2025-03-20", "2025-09-15", "2026-03-18"]) {
  createMeeting({
    companyId: aarna.id,
    meetingType: "board",
    meetingDate: date,
    noticeDate: new Date(new Date(date).getTime() - 9 * 86_400_000).toISOString().slice(0, 10),
    attendeeCount: 2,
    boardStrengthOnDate: 2,
    independentDirectorsPresent: 0,
    shorterNoticeConsentCount: null,
    isAdjourned: false,
    minutesEnteredDate: new Date(new Date(date).getTime() + 12 * 86_400_000).toISOString().slice(0, 10),
    agenda: "Half-yearly board meeting under s.173(5)",
    notes: ""
  });
}

upsertFiling({
  companyId: aarna.id,
  obligationId: null,
  formCode: "AOC-4",
  financialYearEnd: "2025-03-31",
  eventId: null,
  dueDate: "2025-09-27",
  filedDate: "2025-09-19",
  srn: "AC5512300",
  status: "filed",
  normalFeeInr: normalFilingFeeInr(aarna.paidUpCapitalInr),
  notes: ""
});

for (const definition of REGISTER_CATALOGUE) {
  upsertRegister({
    companyId: aarna.id,
    registerCode: definition.code,
    isMaintained: true,
    lastUpdatedDate: "2026-04-01",
    keptAt: "Registered office",
    notes: ""
  });
}

/* ------------------------------------------------------------------ */
/* 4. Micro enterprise (Udyam-registered) — small private company,     */
/*    MSME-1 demonstrated from the small-company side, not just the    */
/*    public company above.                                            */
/* ------------------------------------------------------------------ */

const anvi = createCompany({
  ...base,
  cin: "U29253GJ2016PTC115678",
  name: "Anvi Fasteners Private Limited",
  companyClass: "private",
  incorporationDate: "2016-11-10",
  paidUpCapitalInr: 25 * LAKH,
  turnoverInr: 3.2 * CRORE,
  netWorthInr: 60 * LAKH,
  netProfitInr: 22 * LAKH,
  outstandingLoansDebenturesDepositsInr: 40 * LAKH,
  bankBorrowingsInr: 35 * LAKH,
  numberOfMembers: 3,
  hasMsmeDuesBeyond45Days: true,
  registeredOfficeState: "Gujarat",
  registeredOfficeCity: "Rajkot"
});

for (const d of [
  { din: "06655221", name: "Bhavesh Anvi", designation: "managing-director" as const, appointmentDate: "2016-11-10" },
  { din: "06655230", name: "Priya Anvi", designation: "director" as const, appointmentDate: "2016-11-10", isWoman: true }
]) {
  addDirector(anvi.id, d);
}

// s.173(5) relaxation applies (small company): two meetings a year, at least 90 days apart.
for (const date of ["2025-04-18", "2025-10-22", "2026-05-06"]) {
  createMeeting({
    companyId: anvi.id,
    meetingType: "board",
    meetingDate: date,
    noticeDate: new Date(new Date(date).getTime() - 7 * 86_400_000).toISOString().slice(0, 10),
    attendeeCount: 2,
    boardStrengthOnDate: 2,
    independentDirectorsPresent: 0,
    shorterNoticeConsentCount: null,
    isAdjourned: false,
    minutesEnteredDate: new Date(new Date(date).getTime() + 10 * 86_400_000).toISOString().slice(0, 10),
    agenda: "Half-yearly board meeting under s.173(5); review of MSME payables ageing",
    notes: ""
  });
}

createMeeting({
  companyId: anvi.id,
  meetingType: "agm",
  meetingDate: "2025-09-12",
  noticeDate: "2025-08-19",
  attendeeCount: 3,
  boardStrengthOnDate: 2,
  independentDirectorsPresent: 0,
  shorterNoticeConsentCount: null,
  isAdjourned: false,
  minutesEnteredDate: "2025-09-30",
  agenda: "Adoption of accounts for FY 2024-25; ratification of auditor",
  notes: ""
});

const anviFee = normalFilingFeeInr(anvi.paidUpCapitalInr);

upsertFiling({
  companyId: anvi.id,
  obligationId: null,
  formCode: "AOC-4",
  financialYearEnd: "2025-03-31",
  eventId: null,
  dueDate: "2025-10-12",
  filedDate: "2025-10-08",
  srn: "AD3390112",
  status: "filed",
  normalFeeInr: anviFee,
  notes: ""
});
upsertFiling({
  companyId: anvi.id,
  obligationId: null,
  formCode: "MGT-7A",
  financialYearEnd: "2025-03-31",
  eventId: null,
  dueDate: "2025-11-11",
  filedDate: "2025-11-05",
  srn: "AD3391567",
  status: "filed",
  normalFeeInr: anviFee,
  notes: ""
});

// Registered office moved within the same state — INC-22, still open.
createEvent({
  companyId: anvi.id,
  eventType: "registered-office-changed",
  eventDate: "2026-07-20",
  description: "Registered office shifted from Gondal Road to the new GIDC Metoda unit, within Rajkot",
  referenceId: null,
  amountInr: null
});

for (const definition of REGISTER_CATALOGUE) {
  upsertRegister({
    companyId: anvi.id,
    registerCode: definition.code,
    isMaintained: true,
    lastUpdatedDate: "2026-04-10",
    keptAt: "Registered office",
    notes: ""
  });
}

/* ------------------------------------------------------------------ */
/* Close out the pre-onboarding history.                               */
/*                                                                     */
/* A real engagement starts on a date: everything due before it was    */
/* either done by the previous adviser or dealt with on takeover. Left */
/* untouched, the engine would correctly but uselessly report years of */
/* historic defaults and every company would score zero. Closing the   */
/* history at the start of the current financial year leaves exactly   */
/* the live workload visible.                                          */
/* ------------------------------------------------------------------ */

const ONBOARDED_ON = "2026-04-01";

for (const company of listCompanies()) {
  const context = getCompanyContext(company.id)!;
  let closed = 0;
  for (const obligation of context.snapshot.statuses) {
    if (obligation.state !== "overdue") continue;
    if (obligation.dueDate >= ONBOARDED_ON) continue;
    upsertFiling({
      companyId: company.id,
      obligationId: obligation.id,
      formCode: obligation.formCode ?? "",
      financialYearEnd: obligation.financialYearEnd,
      eventId: obligation.eventId,
      dueDate: obligation.dueDate,
      // Filed on the due date, so no additional fee or penalty is carried forward.
      filedDate: obligation.dueDate,
      srn: obligation.formCode ? `LEGACY-${obligation.formCode.replace(/[^A-Z0-9]/g, "")}` : null,
      status: "filed",
      normalFeeInr: obligation.normalFeeInr,
      notes: `Closed on onboarding (${ONBOARDED_ON}) — evidence held in the predecessor's file.`
    });
    closed += 1;
  }
  console.log(`  ${company.name}: closed ${closed} pre-onboarding obligations.`);
}

console.log(`\nSeeded ${listCompanies().length} companies:`);
for (const c of listCompanies()) console.log(`  ${c.cin}  ${c.name}`);
