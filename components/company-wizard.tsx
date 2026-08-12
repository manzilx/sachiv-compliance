"use client";

/**
 * Six-step onboarding wizard. The teaching step is Financials: as figures are typed the
 * ten applicability tests re-run live (they are pure and client-safe), so the user sees
 * WHICH thresholds flip and why the numbers matter. The Review step renders the computed
 * calendar BEFORE anything is saved — no surprises after the fact.
 */

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { assessAllApplicability } from "@/lib/companies-act/applicability";
import { assessSmallCompany } from "@/lib/companies-act/classification";
import { formatInr } from "@/lib/companies-act/classification";
import { todayIso } from "@/lib/companies-act/dates";
import { registersFor } from "@/lib/companies-act/registers";
import { buildObligations, recentFinancialYearEnds } from "@/lib/compliance";
import type { Company, DirectorDesignation, KmpRole, Meeting } from "@/lib/types";

const STEPS = ["Identity", "Financials", "Board & KMP", "History", "Registers", "Review"] as const;

interface DirectorDraft {
  din: string;
  name: string;
  designation: DirectorDesignation;
  appointmentDate: string;
  isWoman: boolean;
  isResidentInIndia: boolean;
}

interface KmpDraft {
  name: string;
  role: KmpRole;
  appointmentDate: string;
  membershipNumber: string;
}

const emptyDirector = (): DirectorDraft => ({
  din: "",
  name: "",
  designation: "director",
  appointmentDate: todayIso(),
  isWoman: false,
  isResidentInIndia: true
});

const emptyKmp = (): KmpDraft => ({ name: "", role: "company-secretary", appointmentDate: todayIso(), membershipNumber: "" });

export function CompanyWizard() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* Step 1 — identity */
  const [cin, setCin] = useState("");
  const [name, setName] = useState("");
  const [companyClass, setCompanyClass] = useState<Company["companyClass"]>("private");
  const [category, setCategory] = useState<Company["category"]>("company-limited-by-shares");
  const [listingStatus, setListingStatus] = useState<Company["listingStatus"]>("unlisted");
  const [isSection8, setIsSection8] = useState(false);
  const [isNidhi, setIsNidhi] = useState(false);
  const [isGovernmentCompany, setIsGovernmentCompany] = useState(false);
  const [isHoldingCompany, setIsHoldingCompany] = useState(false);
  const [isSubsidiaryCompany, setIsSubsidiaryCompany] = useState(false);
  const [incorporationDate, setIncorporationDate] = useState("");
  const [financialYearEnd, setFinancialYearEnd] = useState("03-31");
  const [registeredOfficeState, setRegisteredOfficeState] = useState("");
  const [registeredOfficeCity, setRegisteredOfficeCity] = useState("");

  /* Step 2 — financials */
  const [paidUpCapitalInr, setPaidUpCapitalInr] = useState(0);
  const [turnoverInr, setTurnoverInr] = useState(0);
  const [netWorthInr, setNetWorthInr] = useState(0);
  const [netProfitInr, setNetProfitInr] = useState(0);
  const [outstandingLoansDebenturesDepositsInr, setOutstandingLoans] = useState(0);
  const [bankBorrowingsInr, setBankBorrowingsInr] = useState(0);
  const [outstandingDepositsInr, setOutstandingDepositsInr] = useState(0);
  const [numberOfMembers, setNumberOfMembers] = useState(2);
  const [acceptsPublicDeposits, setAcceptsPublicDeposits] = useState(false);
  const [costRecordsSector, setCostRecordsSector] = useState<Company["costRecordsSector"]>("none");
  const [hasMsmeDuesBeyond45Days, setHasMsmeDues] = useState(false);

  /* Step 3 — people */
  const [directors, setDirectors] = useState<DirectorDraft[]>([emptyDirector()]);
  const [kmp, setKmp] = useState<KmpDraft[]>([]);

  /* Step 4 — history */
  const [lastAgmDate, setLastAgmDate] = useState("");
  const [boardMeetingDates, setBoardMeetingDates] = useState<string[]>([]);
  const [onboardedOn, setOnboardedOn] = useState(todayIso());

  /* Step 5 — registers */
  const [notMaintained, setNotMaintained] = useState<Set<string>>(new Set());

  /** The candidate company as typed so far — drives every live preview. */
  const candidate: Company = useMemo(
    () => ({
      id: "preview",
      cin,
      name: name || "New company",
      companyClass,
      category,
      listingStatus,
      isSection8,
      isNidhi,
      isGovernmentCompany,
      isHoldingCompany,
      isSubsidiaryCompany,
      incorporationDate: incorporationDate || todayIso(),
      financialYearEnd,
      registeredOfficeState,
      registeredOfficeCity,
      paidUpCapitalInr,
      turnoverInr,
      netWorthInr,
      netProfitInr,
      outstandingLoansDebenturesDepositsInr,
      bankBorrowingsInr,
      outstandingDepositsInr,
      numberOfMembers,
      acceptsPublicDeposits,
      costRecordsSector,
      hasMsmeDuesBeyond45Days,
      createdAt: "",
      updatedAt: ""
    }),
    [
      cin, name, companyClass, category, listingStatus, isSection8, isNidhi, isGovernmentCompany,
      isHoldingCompany, isSubsidiaryCompany, incorporationDate, financialYearEnd, registeredOfficeState,
      registeredOfficeCity, paidUpCapitalInr, turnoverInr, netWorthInr, netProfitInr,
      outstandingLoansDebenturesDepositsInr, bankBorrowingsInr, outstandingDepositsInr, numberOfMembers,
      acceptsPublicDeposits, costRecordsSector, hasMsmeDuesBeyond45Days
    ]
  );

  const applicability = useMemo(() => assessAllApplicability(candidate), [candidate]);
  const small = useMemo(() => assessSmallCompany(candidate), [candidate]);
  const applicableRegisters = useMemo(() => registersFor(candidate), [candidate]);

  /** Review-step calendar: exactly what the engine will raise, before saving. */
  const previewObligations = useMemo(() => {
    if (step !== STEPS.length - 1) return [];
    const meetings: Meeting[] = [
      ...(lastAgmDate
        ? [{
            id: "preview-agm", companyId: "preview", meetingType: "agm" as const, meetingDate: lastAgmDate,
            noticeDate: null, attendeeCount: 0, boardStrengthOnDate: null, independentDirectorsPresent: 0,
            shorterNoticeConsentCount: null, isAdjourned: false, minutesEnteredDate: null, agenda: "", notes: ""
          }]
        : []),
      ...boardMeetingDates.filter(Boolean).map((d, i) => ({
        id: `preview-bm-${i}`, companyId: "preview", meetingType: "board" as const, meetingDate: d,
        noticeDate: null, attendeeCount: 0, boardStrengthOnDate: null, independentDirectorsPresent: 0,
        shorterNoticeConsentCount: null, isAdjourned: false, minutesEnteredDate: null, agenda: "", notes: ""
      }))
    ];
    return buildObligations({
      company: candidate,
      events: [],
      meetings,
      filings: [],
      registers: [],
      kmp: kmp
        .filter((k) => k.name.trim().length >= 2)
        .map((k, i) => ({
          id: `preview-kmp-${i}`,
          companyId: "preview",
          name: k.name,
          role: k.role,
          appointmentDate: k.appointmentDate,
          cessationDate: null,
          membershipNumber: k.membershipNumber || null
        })),
      financialYearEnds: recentFinancialYearEnds(candidate, todayIso())
    });
  }, [step, candidate, lastAgmDate, boardMeetingDates, kmp]);

  function stepError(): string | null {
    if (step === 0) {
      if (cin.length !== 21) return "A CIN is exactly 21 characters.";
      if (name.trim().length < 2) return "Enter the company's name.";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(incorporationDate)) return "Enter the incorporation date.";
      if (!/^\d{2}-\d{2}$/.test(financialYearEnd)) return "Financial year end is MM-DD, e.g. 03-31.";
    }
    if (step === 2) {
      for (const d of directors) {
        if (!/^\d{8}$/.test(d.din)) return `DIN for ${d.name || "a director"} must be 8 digits.`;
        if (d.name.trim().length < 2) return "Every director needs a name.";
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d.appointmentDate)) return "Every director needs an appointment date.";
      }
      for (const k of kmp) {
        if (k.name.trim().length < 2) return "Every KMP needs a name.";
      }
    }
    if (step === 3 && !/^\d{4}-\d{2}-\d{2}$/.test(onboardedOn)) return "Set the onboarding cutoff date.";
    return null;
  }

  function next() {
    const problem = stepError();
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/companies/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company: {
            cin, name, companyClass, category, listingStatus, isSection8, isNidhi, isGovernmentCompany,
            isHoldingCompany, isSubsidiaryCompany, incorporationDate, financialYearEnd,
            registeredOfficeState, registeredOfficeCity, paidUpCapitalInr, turnoverInr, netWorthInr,
            netProfitInr, outstandingLoansDebenturesDepositsInr, bankBorrowingsInr, outstandingDepositsInr,
            numberOfMembers, acceptsPublicDeposits, costRecordsSector, hasMsmeDuesBeyond45Days
          },
          directors: directors.map((d) => ({ ...d, dscExpiryDate: null, lastKycFinancialYearEnd: null })),
          kmp: kmp.map((k) => ({ ...k, membershipNumber: k.membershipNumber || null })),
          lastAgmDate: lastAgmDate || null,
          boardMeetingDates: boardMeetingDates.filter(Boolean),
          registers: applicableRegisters.map((r) => ({ registerCode: r.code, isMaintained: !notMaintained.has(r.code) })),
          onboardedOn
        })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Could not onboard the company.");
      router.push(`/companies/${payload.companyId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not onboard the company.");
      setBusy(false);
    }
  }

  const inr = (value: number, set: (n: number) => void, id: string, label: string, note?: string) => (
    <div>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="number"
        min={0}
        value={value === 0 ? "" : value}
        placeholder="0"
        onChange={(e) => set(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
      />
      <div className="wizard-hint">{value > 0 ? formatInr(value) : note ?? "whole rupees"}</div>
    </div>
  );

  return (
    <div className="wizard">
      <div className="wizard-rail">
        {STEPS.map((label, i) => (
          <button
            key={label}
            className="wizard-step"
            data-state={i === step ? "current" : i < step ? "done" : "todo"}
            onClick={() => (i < step ? setStep(i) : undefined)}
          >
            <span className="wizard-step-index">{i + 1}</span>
            {label}
          </button>
        ))}
      </div>

      <div className="card">
        {step === 0 && (
          <div className="stack" style={{ gap: 12 }}>
            <div className="row">
              <div style={{ flex: 2 }}>
                <label htmlFor="wz-name">Company name</label>
                <input id="wz-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Meridian Infratech Private Limited" />
              </div>
              <div style={{ flex: 2 }}>
                <label htmlFor="wz-cin">CIN</label>
                <input id="wz-cin" className="mono" value={cin} maxLength={21} onChange={(e) => setCin(e.target.value.toUpperCase().trim())} placeholder="U45200MH2019PTC324118" />
                <div className="wizard-hint">{cin.length}/21 characters</div>
              </div>
            </div>
            <div className="row">
              <div>
                <label htmlFor="wz-class">Class</label>
                <select id="wz-class" value={companyClass} onChange={(e) => setCompanyClass(e.target.value as Company["companyClass"])}>
                  <option value="private">Private</option>
                  <option value="public">Public</option>
                  <option value="opc">One Person Company</option>
                </select>
              </div>
              <div>
                <label htmlFor="wz-category">Category</label>
                <select id="wz-category" value={category} onChange={(e) => setCategory(e.target.value as Company["category"])}>
                  <option value="company-limited-by-shares">Limited by shares</option>
                  <option value="company-limited-by-guarantee">Limited by guarantee</option>
                  <option value="unlimited-company">Unlimited</option>
                </select>
              </div>
              <div>
                <label htmlFor="wz-listing">Listing</label>
                <select id="wz-listing" value={listingStatus} onChange={(e) => setListingStatus(e.target.value as Company["listingStatus"])}>
                  <option value="unlisted">Unlisted</option>
                  <option value="listed">Listed</option>
                </select>
              </div>
            </div>
            <div className="row">
              <div>
                <label htmlFor="wz-inc">Incorporated on</label>
                <input id="wz-inc" type="date" value={incorporationDate} onChange={(e) => setIncorporationDate(e.target.value)} />
              </div>
              <div>
                <label htmlFor="wz-fye">Financial year end (MM-DD)</label>
                <input id="wz-fye" value={financialYearEnd} onChange={(e) => setFinancialYearEnd(e.target.value)} placeholder="03-31" />
              </div>
              <div>
                <label htmlFor="wz-state">State</label>
                <input id="wz-state" value={registeredOfficeState} onChange={(e) => setRegisteredOfficeState(e.target.value)} placeholder="Maharashtra" />
              </div>
              <div>
                <label htmlFor="wz-city">City</label>
                <input id="wz-city" value={registeredOfficeCity} onChange={(e) => setRegisteredOfficeCity(e.target.value)} placeholder="Mumbai" />
              </div>
            </div>
            <div className="row wizard-flags">
              <label><input type="checkbox" checked={isSection8} onChange={(e) => setIsSection8(e.target.checked)} /> Section 8 licence</label>
              <label><input type="checkbox" checked={isNidhi} onChange={(e) => setIsNidhi(e.target.checked)} /> Nidhi</label>
              <label><input type="checkbox" checked={isGovernmentCompany} onChange={(e) => setIsGovernmentCompany(e.target.checked)} /> Government company</label>
              <label><input type="checkbox" checked={isHoldingCompany} onChange={(e) => setIsHoldingCompany(e.target.checked)} /> Has subsidiary / associate / JV</label>
              <label><input type="checkbox" checked={isSubsidiaryCompany} onChange={(e) => setIsSubsidiaryCompany(e.target.checked)} /> Is itself a subsidiary</label>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="wizard-financials">
            <div className="stack" style={{ gap: 12 }}>
              <div className="row">
                {inr(paidUpCapitalInr, setPaidUpCapitalInr, "wz-capital", "Paid-up capital (₹)")}
                {inr(turnoverInr, setTurnoverInr, "wz-turnover", "Turnover (₹)")}
              </div>
              <div className="row">
                {inr(netWorthInr, setNetWorthInr, "wz-networth", "Net worth (₹)")}
                {inr(netProfitInr, setNetProfitInr, "wz-netprofit", "Net profit, preceding FY (₹)")}
              </div>
              <div className="row">
                {inr(outstandingLoansDebenturesDepositsInr, setOutstandingLoans, "wz-loans", "Loans, debentures & deposits outstanding (₹)")}
                {inr(bankBorrowingsInr, setBankBorrowingsInr, "wz-borrowings", "Bank & PFI borrowings (₹)")}
              </div>
              <div className="row">
                {inr(outstandingDepositsInr, setOutstandingDepositsInr, "wz-deposits", "Public deposits outstanding (₹)")}
                <div>
                  <label htmlFor="wz-members">Members</label>
                  <input id="wz-members" type="number" min={1} value={numberOfMembers} onChange={(e) => setNumberOfMembers(Math.max(1, Math.floor(Number(e.target.value) || 1)))} />
                </div>
                <div>
                  <label htmlFor="wz-cost">Cost records sector (Rule 3)</label>
                  <select id="wz-cost" value={costRecordsSector} onChange={(e) => setCostRecordsSector(e.target.value as Company["costRecordsSector"])}>
                    <option value="none">Not in a prescribed sector</option>
                    <option value="regulated">Regulated sector</option>
                    <option value="non-regulated">Non-regulated sector</option>
                  </select>
                </div>
              </div>
              <div className="row wizard-flags">
                <label><input type="checkbox" checked={acceptsPublicDeposits} onChange={(e) => setAcceptsPublicDeposits(e.target.checked)} /> Accepts public deposits</label>
                <label><input type="checkbox" checked={hasMsmeDuesBeyond45Days} onChange={(e) => setHasMsmeDues(e.target.checked)} /> MSME dues outstanding beyond 45 days</label>
              </div>
            </div>

            <div className="wizard-preview">
              <div className="eyebrow">Live applicability — flips as you type</div>
              <div className="note" style={{ marginBottom: 8 }}>
                {small.isSmallCompany ? "Small company under s.2(85)." : "Not a small company."} {small.reason}
              </div>
              {applicability.map((a) => (
                <div key={a.key} className="wizard-applicability" data-applicable={a.applicable}>
                  <span className={a.applicable ? "badge badge-accent" : "badge badge-neutral"}>
                    {a.applicable ? "applies" : "—"}
                  </span>
                  <div>
                    <strong>{a.label}</strong>
                    <div className="wizard-hint">{a.reason}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="stack" style={{ gap: 16 }}>
            <div>
              <div className="eyebrow" style={{ marginBottom: 6 }}>Directors</div>
              {directors.map((d, i) => (
                <div key={i} className="row wizard-person">
                  <div>
                    <label>DIN</label>
                    <input className="mono" value={d.din} maxLength={8} onChange={(e) => setDirectors(directors.map((x, j) => (j === i ? { ...x, din: e.target.value.replace(/\D/g, "") } : x)))} placeholder="07412233" />
                  </div>
                  <div style={{ flex: 2 }}>
                    <label>Name</label>
                    <input value={d.name} onChange={(e) => setDirectors(directors.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                  </div>
                  <div>
                    <label>Designation</label>
                    <select value={d.designation} onChange={(e) => setDirectors(directors.map((x, j) => (j === i ? { ...x, designation: e.target.value as DirectorDesignation } : x)))}>
                      <option value="director">Director</option>
                      <option value="managing-director">Managing director</option>
                      <option value="whole-time-director">Whole-time director</option>
                      <option value="independent-director">Independent director</option>
                      <option value="nominee-director">Nominee director</option>
                      <option value="additional-director">Additional director</option>
                      <option value="alternate-director">Alternate director</option>
                    </select>
                  </div>
                  <div>
                    <label>Appointed</label>
                    <input type="date" value={d.appointmentDate} onChange={(e) => setDirectors(directors.map((x, j) => (j === i ? { ...x, appointmentDate: e.target.value } : x)))} />
                  </div>
                  <div className="wizard-person-flags">
                    <label><input type="checkbox" checked={d.isWoman} onChange={(e) => setDirectors(directors.map((x, j) => (j === i ? { ...x, isWoman: e.target.checked } : x)))} /> Woman</label>
                    <label><input type="checkbox" checked={d.isResidentInIndia} onChange={(e) => setDirectors(directors.map((x, j) => (j === i ? { ...x, isResidentInIndia: e.target.checked } : x)))} /> Resident</label>
                  </div>
                  <button onClick={() => setDirectors(directors.filter((_, j) => j !== i))} disabled={directors.length === 1} title="Remove">
                    ✕
                  </button>
                </div>
              ))}
              <button onClick={() => setDirectors([...directors, emptyDirector()])}>+ Add director</button>
            </div>

            <div>
              <div className="eyebrow" style={{ marginBottom: 6 }}>Key managerial personnel (where appointed)</div>
              {kmp.map((k, i) => (
                <div key={i} className="row wizard-person">
                  <div style={{ flex: 2 }}>
                    <label>Name</label>
                    <input value={k.name} onChange={(e) => setKmp(kmp.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                  </div>
                  <div>
                    <label>Role</label>
                    <select value={k.role} onChange={(e) => setKmp(kmp.map((x, j) => (j === i ? { ...x, role: e.target.value as KmpRole } : x)))}>
                      <option value="company-secretary">Company Secretary</option>
                      <option value="cfo">CFO</option>
                      <option value="managing-director">Managing director</option>
                      <option value="whole-time-director">Whole-time director</option>
                      <option value="ceo">CEO</option>
                      <option value="manager">Manager</option>
                    </select>
                  </div>
                  <div>
                    <label>Appointed</label>
                    <input type="date" value={k.appointmentDate} onChange={(e) => setKmp(kmp.map((x, j) => (j === i ? { ...x, appointmentDate: e.target.value } : x)))} />
                  </div>
                  <div>
                    <label>Membership no.</label>
                    <input value={k.membershipNumber} onChange={(e) => setKmp(kmp.map((x, j) => (j === i ? { ...x, membershipNumber: e.target.value } : x)))} placeholder="ACS 28914" />
                  </div>
                  <button onClick={() => setKmp(kmp.filter((_, j) => j !== i))} title="Remove">✕</button>
                </div>
              ))}
              <button onClick={() => setKmp([...kmp, emptyKmp()])}>+ Add KMP</button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="stack" style={{ gap: 14 }}>
            <div className="row">
              <div>
                <label htmlFor="wz-agm">Last AGM actually held (leave blank if none)</label>
                <input id="wz-agm" type="date" value={lastAgmDate} onChange={(e) => setLastAgmDate(e.target.value)} />
              </div>
              <div>
                <label htmlFor="wz-cutoff">Onboarding cutoff</label>
                <input id="wz-cutoff" type="date" value={onboardedOn} onChange={(e) => setOnboardedOn(e.target.value)} />
                <div className="wizard-hint">Everything due before this date is closed as handled by the predecessor.</div>
              </div>
            </div>
            <div>
              <div className="eyebrow" style={{ marginBottom: 6 }}>Recent board meetings</div>
              {boardMeetingDates.map((d, i) => (
                <div key={i} className="row" style={{ marginBottom: 6 }}>
                  <input type="date" value={d} onChange={(e) => setBoardMeetingDates(boardMeetingDates.map((x, j) => (j === i ? e.target.value : x)))} />
                  <button onClick={() => setBoardMeetingDates(boardMeetingDates.filter((_, j) => j !== i))} title="Remove">✕</button>
                </div>
              ))}
              <button onClick={() => setBoardMeetingDates([...boardMeetingDates, ""])}>+ Add meeting date</button>
              <div className="wizard-hint" style={{ marginTop: 6 }}>
                The s.173 count and gap tests run on these, so record at least the current and previous calendar year.
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div>
            <div className="note" style={{ marginBottom: 10 }}>
              {applicableRegisters.length} registers apply to this company. Untick any that are NOT currently
              maintained — each becomes a finding to fix, not a silent gap.
            </div>
            {applicableRegisters.map((r) => (
              <label key={r.code} className="wizard-register">
                <input
                  type="checkbox"
                  checked={!notMaintained.has(r.code)}
                  onChange={(e) => {
                    const nextSet = new Set(notMaintained);
                    if (e.target.checked) nextSet.delete(r.code);
                    else nextSet.add(r.code);
                    setNotMaintained(nextSet);
                  }}
                />
                <span className="mono" style={{ minWidth: 64 }}>{r.code}</span>
                <span>{r.name}</span>
              </label>
            ))}
          </div>
        )}

        {step === 5 && (
          <div className="stack" style={{ gap: 12 }}>
            <div className="note">
              <strong>{name || "This company"}</strong> — {candidate.companyClass === "opc" ? "One Person Company" : candidate.companyClass}, incorporated{" "}
              {incorporationDate}. {small.isSmallCompany ? "Small company under s.2(85)." : "Not a small company."}{" "}
              {directors.length} director(s), {kmp.length} KMP. {applicability.filter((a) => a.applicable).length} of{" "}
              {applicability.length} threshold tests apply. Obligations due before <strong>{onboardedOn}</strong> will be
              closed on onboarding.
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Form</th>
                    <th>Obligation</th>
                    <th>Due</th>
                    <th>Basis</th>
                    <th>At onboarding</th>
                  </tr>
                </thead>
                <tbody>
                  {previewObligations.map((o) => (
                    <tr key={o.id}>
                      <td className="mono">{o.formCode ?? "—"}</td>
                      <td>{o.title}</td>
                      <td className="num">{o.dueDate}</td>
                      <td className="muted" style={{ maxWidth: 380 }}>{o.dueDateBasis}</td>
                      <td>
                        {o.dueDate < onboardedOn ? (
                          <span className="badge badge-neutral">closed as historic</span>
                        ) : (
                          <span className="badge badge-accent">live</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {previewObligations.length === 0 ? (
                    <tr><td colSpan={5} className="empty">Nothing in the calendar window.</td></tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {error ? <div className="err">{error}</div> : null}

        <div className="wizard-nav">
          <button disabled={busy || step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>
            ← Back
          </button>
          {step < STEPS.length - 1 ? (
            <button className="primary" disabled={busy} onClick={next}>
              Continue →
            </button>
          ) : (
            <button className="primary" disabled={busy} onClick={submit}>
              {busy ? <span className="spinner" /> : "Onboard the company"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
