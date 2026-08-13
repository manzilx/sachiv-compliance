/**
 * The practitioner playbook — the method behind each recurring obligation.
 *
 * The calendar says WHAT is due and WHEN; this catalogue says why it matters, what must
 * happen first, how the work is actually done, what is attached, and who signs. It is a
 * frozen data catalogue in the same spirit as registers.ts: prose lives here, never in a
 * component, and a pure lookup folds it onto live data.
 *
 * Client-safe on purpose — no server imports — because obligation rows render it in the
 * browser. Coverage is deliberately partial: `getPlaybook` returns null for a key with no
 * entry and the UI degrades to the obligation's own description, so adding a playbook is
 * always additive and never blocking.
 *
 * Keyed by `Obligation.guidanceKey`: the e-form code for a filing ("AOC-4", "DIR-3 KYC"),
 * the governance key for a duty with no form ("agm", "mbp-1").
 */

export interface PlaybookStep {
  title: string;
  detail: string;
  /** The artefact the step leaves behind — the thing that goes in the file. */
  produces: string;
}

export interface ObligationPlaybook {
  key: string;
  /** The consequence in one paragraph — what this filing protects, not the citation. */
  whyItMatters: string;
  /** What actually happens on default — DIN deactivation, void charge, strike-off. */
  consequenceOfDefault: string;
  /** What must exist BEFORE the form can be filed at all. */
  prerequisites: string[];
  steps: PlaybookStep[];
  /** What is attached to the e-form. */
  attachments: string[];
  whoSigns: string;
  commonMistakes: string[];
  references: string[];
}

const PLAYBOOKS: Record<string, Omit<ObligationPlaybook, "key">> = {
  /* ================================================================ */
  /* Annual filings                                                    */
  /* ================================================================ */

  "AOC-4": {
    whyItMatters:
      "The filed financial statements are the company's public financial record. Banks price credit off them, counterparties run due diligence on them, and the Registrar's compliance history starts from whether they arrived on time. Until they are filed the company's public file shows no accounts, which reads as distress.",
    consequenceOfDefault:
      "The additional fee is ₹100 for every day of delay with no upper limit — it never stops running. On top of that, s.137(3) fixes a penalty of ₹10,000 on the company plus ₹100 a day continuing (capped at ₹2,00,000), and ₹10,000 plus ₹100 a day on the managing director, CFO or other charged director (capped at ₹50,000). Persistent non-filing feeds the s.164(2) directors' disqualification test — three consecutive years of not filing financial statements disqualifies every director.",
    prerequisites: [
      "Financial statements audited, and signed under s.134(1) by the chairperson (if authorised) or two directors including the managing director, plus the CFO and CS where appointed",
      "Board's report approved by the Board and signed",
      "AGM held and the accounts adopted — or, where the AGM was adjourned without adopting them, the unadopted accounts are filed provisionally within 30 days of the original meeting",
      "Digital signature certificate of the signing director current, and the director's DIN active"
    ],
    steps: [
      {
        title: "Close the audit and get the statements signed",
        detail:
          "The auditor's report must be in hand and the financial statements signed under s.134 before anything else can move — the Board's report and the AGM notice both depend on them.",
        produces: "Signed financial statements and auditor's report"
      },
      {
        title: "Approve the Board's report",
        detail:
          "Approve at a board meeting, with every annexure s.134(3) requires — AOC-2 for related party contracts, the CSR annual report where s.135 applies, the secretarial audit report in MR-3 where Rule 9 applies.",
        produces: "Signed Board's report with annexures"
      },
      {
        title: "Adopt at the AGM",
        detail: "Lay the statements before the members and have them adopted by ordinary resolution. The 30-day filing clock runs from this date.",
        produces: "AGM minutes recording adoption"
      },
      {
        title: "Check the XBRL gate",
        detail:
          "Listed companies and their Indian subsidiaries, companies with paid-up capital of ₹5 crore or more, and companies with turnover of ₹100 crore or more file in XBRL (AOC-4 XBRL), which needs tagging time — do not discover this on day 28.",
        produces: "XBRL instance document, where applicable"
      },
      {
        title: "File within 30 days of the AGM",
        detail: "Attach everything, pay the normal fee, and diarise the SRN and challan into the filing register.",
        produces: "SRN and paid challan"
      }
    ],
    attachments: [
      "Audited financial statements (standalone)",
      "Auditor's report",
      "Board's report with every annexure",
      "AOC-1 statement of subsidiaries, associates and joint ventures, where any exist",
      "CSR-2 addendum where s.135 applies"
    ],
    whoSigns:
      "A director with an active DSC signs the e-form; it is certified by a practising CS, CA or CMA except for an OPC or small company.",
    commonMistakes: [
      "Missing the XBRL applicability test and running out the 30 days on tagging",
      "Treating an adjourned AGM as pausing the clock — unadopted accounts must still be filed provisionally within 30 days of the original meeting",
      "Forgetting AOC-4 CFS where the company has any subsidiary, associate or joint venture",
      "Assuming an AGM extension granted by the Registrar also extends anything else — it only moves the anchor date"
    ],
    references: ["s.137, Companies Act, 2013", "Rule 12, Companies (Accounts) Rules, 2014", "s.134(1)", "s.164(2)(b)"]
  },

  "AOC-4 CFS": {
    whyItMatters:
      "Where the company has a subsidiary, associate or joint venture, s.129(3) makes the consolidated statements as mandatory as the standalone ones, and the group picture is what a lender or acquirer actually reads.",
    consequenceOfDefault:
      "The same regime as AOC-4 — ₹100 a day of additional fee without limit, and the s.137(3) penalties on the company and its officers.",
    prerequisites: [
      "Consolidated financial statements prepared and audited",
      "AOC-1 completed for every subsidiary, associate and joint venture",
      "The standalone AOC-4 ready to file alongside"
    ],
    steps: [
      {
        title: "Consolidate and audit",
        detail: "Prepare the consolidated statements under Schedule III and the applicable accounting standards, and have them audited.",
        produces: "Audited consolidated financial statements"
      },
      {
        title: "Complete AOC-1",
        detail: "One statement covering the salient features of each subsidiary, associate and joint venture, annexed to the standalone statements.",
        produces: "AOC-1"
      },
      {
        title: "Adopt and file with the standalone set",
        detail: "The consolidated statements are laid and adopted at the same AGM, and AOC-4 CFS is filed within the same 30 days.",
        produces: "SRN"
      }
    ],
    attachments: ["Audited consolidated financial statements", "Auditor's report on the consolidated statements", "AOC-1"],
    whoSigns: "As for AOC-4 — a director signs, with professional certification except for an OPC or small company.",
    commonMistakes: [
      "Consolidating only subsidiaries and missing associates and joint ventures, which enter by the equity method",
      "Filing the standalone AOC-4 on time and letting the CFS slip — each carries its own additional fee"
    ],
    references: ["s.129(3)", "s.137(1)", "Rule 12, Companies (Accounts) Rules, 2014"]
  },

  "MGT-7": {
    whyItMatters:
      "The annual return is the company's public register in miniature — capital, members, directors, meetings, remuneration — and the document a diligence team opens first. It is also the reference point for s.164 disqualification: it is one of the two filings whose three-year absence disqualifies the entire board.",
    consequenceOfDefault:
      "₹100 a day of additional fee with no ceiling, and under s.92(5) a penalty of ₹10,000 plus ₹100 a day continuing on the company (capped at ₹2,00,000) and on every officer in default (capped at ₹50,000). Three consecutive years unfiled disqualifies every director under s.164(2)(b).",
    prerequisites: [
      "AGM held (the 60-day clock runs from it, or from the last permissible date where none was held)",
      "Shareholding, transfers and beneficial-interest positions reconciled to the register of members as at the financial year end",
      "MGT-8 certification arranged where the company is listed, or has paid-up capital of ₹10 crore or more, or turnover of ₹50 crore or more"
    ],
    steps: [
      {
        title: "Freeze the year-end position",
        detail:
          "Extract members, debenture holders and the indebtedness position as at the financial year end from the registers, and reconcile share transfers during the year against MGT-1.",
        produces: "Reconciled shareholding and transfer schedule"
      },
      {
        title: "Compile the year's governance record",
        detail: "Board, committee and general meetings with dates and attendance; directors and KMP with changes; remuneration; penalties and compounding during the year.",
        produces: "Meeting and management particulars"
      },
      {
        title: "Obtain MGT-8 where the thresholds bite",
        detail: "A practising CS certifies the return for a listed company or one crossing ₹10 crore paid-up capital or ₹50 crore turnover — engage them before the deadline week.",
        produces: "MGT-8 certificate"
      },
      {
        title: "Sign and file within 60 days of the AGM",
        detail: "File with the fee and keep a copy of the return; s.94 requires it to be preserved and open to inspection.",
        produces: "SRN and filed return"
      }
    ],
    attachments: ["List of shareholders and debenture holders", "MGT-8 where applicable", "Approval orders or extension letters, where any"],
    whoSigns:
      "A director and the company secretary; where there is no company secretary, a company secretary in practice. This is one signature the CS cannot delegate away.",
    commonMistakes: [
      "Working from the AGM date the notice promised rather than the date the meeting was actually held",
      "Missing the MGT-8 thresholds — the turnover limb at ₹50 crore catches companies that feel small",
      "Leaving the indebtedness figure blank instead of reconciling it to the charge register"
    ],
    references: ["s.92, Companies Act, 2013", "Rule 11 and Rule 12, Companies (Management and Administration) Rules, 2014", "s.164(2)(b)"]
  },

  "MGT-7A": {
    whyItMatters:
      "The abridged annual return keeps a small company or OPC on the public record without the full MGT-7 apparatus. It is lighter, not optional — the s.92 clock and penalties are identical.",
    consequenceOfDefault:
      "Exactly as MGT-7: ₹100 a day of additional fee without limit, the s.92(5) penalties, and the s.164(2)(b) disqualification test after three consecutive unfiled years.",
    prerequisites: [
      "Small-company or OPC status actually verified for the year — the s.2(85) thresholds are tested on paid-up capital (₹4 crore) and turnover (₹40 crore), and a holding, subsidiary, s.8, or body-corporate-ruled company is never small",
      "For an OPC: the notional AGM date established, since the 60 days run from six months after the year end"
    ],
    steps: [
      {
        title: "Confirm the entitlement to the abridged form",
        detail: "Re-test s.2(85) against the year's audited figures before filing MGT-7A; a company that outgrew the thresholds files full MGT-7.",
        produces: "Classification note on file"
      },
      {
        title: "Compile the abridged particulars",
        detail: "Members, shareholding and its changes, directors, meetings held and penalties — the abridged form drops debenture and remuneration detail, not accuracy.",
        produces: "Completed return particulars"
      },
      {
        title: "Sign and file within 60 days",
        detail: "From the actual AGM for a small company; from the notional date six months after year end for an OPC.",
        produces: "SRN"
      }
    ],
    attachments: ["List of members", "Any approval or extension orders"],
    whoSigns: "The company secretary, or where there is none, a director of the company.",
    commonMistakes: [
      "Filing MGT-7A on habit after the company crossed the s.2(85) thresholds mid-growth",
      "For an OPC, counting 60 days from the financial year end instead of from the notional AGM date six months later"
    ],
    references: ["s.92(1) proviso", "Rule 11(1), Companies (Management and Administration) Rules, 2014", "s.2(85)"]
  },

  "DPT-3": {
    whyItMatters:
      "DPT-3 is the annual declaration of what the company owes that is NOT a public deposit — director loans, inter-corporate borrowings, advances. Filing it is what keeps those receipts inside the exemptions; the return is the company's evidence that it has not been accepting deposits from the public without authority.",
    consequenceOfDefault:
      "The s.403 additional fee ladder applies to the late return. The deeper risk is characterisation: money received but never reported as an exempt receipt invites treatment as a deposit, and accepting deposits in contravention attracts s.73 read with s.76A — a penalty starting at ₹1 crore or twice the deposit on the company, and for every officer in default up to ₹25 lakh with imprisonment exposure.",
    prerequisites: [
      "Trial balance as at 31 March closed enough to extract every outstanding receipt of money",
      "Each receipt classified against the Rule 2(1)(c) exemption list — director loans (with the director's declaration that the money is not borrowed), inter-corporate loans, share application money aged under 60 days, customer advances aged under 365 days",
      "Auditor's certificate arranged where the return reports deposits proper"
    ],
    steps: [
      {
        title: "Extract and classify every outstanding receipt",
        detail:
          "Walk the borrowings and current liabilities as at 31 March and tag each against its exemption. Anything that fits no exemption is a deposit and changes which part of the form is filed.",
        produces: "Classified schedule of outstanding receipts"
      },
      {
        title: "Collect the supporting declarations",
        detail: "A director whose loan is outstanding must have declared that the amount is not out of borrowed funds; keep the declarations with the working papers.",
        produces: "Director declarations"
      },
      {
        title: "File by 30 June",
        detail: "One return for the position as at 31 March, even where every rupee is exempt — a nil-deposit company still files.",
        produces: "SRN"
      }
    ],
    attachments: ["Auditor's certificate where deposits are reported", "Schedule of exempt receipts", "Director declarations where director loans are outstanding"],
    whoSigns: "A director with an active DSC; certification by a practising professional where the company is not small.",
    commonMistakes: [
      "Believing a nil return is not required — the exempt-receipts limb of Rule 16 catches nearly every company",
      "Missing share application money that has aged past 60 days without allotment, which stops being exempt",
      "Reporting gross borrowings instead of the amount outstanding as at 31 March"
    ],
    references: ["Rule 16, Companies (Acceptance of Deposits) Rules, 2014", "Rule 2(1)(c)", "s.73 and s.76A"]
  },

  "DIR-3 KYC": {
    whyItMatters:
      "KYC keeps each director's DIN alive. A deactivated DIN blocks every e-filing that director signs — which, for a company with one DSC-holding director, silently blocks the entire compliance calendar at the worst possible moment.",
    consequenceOfDefault:
      "The DIN is deactivated on 1 October without further notice, every filing signed by that director fails until it is restored, and reactivation costs ₹5,000 per director. There is no waiver for good conduct.",
    prerequisites: [
      "The list of every individual holding a DIN as at 31 March — directors on this board, and any officer who holds a DIN from elsewhere",
      "Each director's mobile and email reachable, because the form is verified by OTP against both",
      "Each director's DSC current where full DIR-3 KYC (not the web form) is needed"
    ],
    steps: [
      {
        title: "Establish who must file",
        detail: "Every DIN held as at 31 March files — including directors who resigned after 31 March and DINs held by people who are not currently directors anywhere.",
        produces: "KYC checklist by director"
      },
      {
        title: "Choose the form per director",
        detail: "DIR-3 KYC-WEB where nothing changed since last year — minutes to complete. Full DIR-3 KYC, with DSC and professional certification, where mobile, email or any particular changed.",
        produces: "Form selection per director"
      },
      {
        title: "Complete by 30 September, not in the last week",
        detail: "The OTP verification depends on each director being personally reachable; chase the travelling director in August, not on deadline day.",
        produces: "Acknowledgement per director"
      }
    ],
    attachments: ["For the full form: proof of address, and attestation where the director is a foreign national"],
    whoSigns: "The director personally, verified by OTP on mobile and email; the full form is also certified by a practising professional.",
    commonMistakes: [
      "Tracking KYC for the company's directors only and missing a DIN the CFO or a former director still holds",
      "Using the web form after a mobile or email change, which requires the full form",
      "Leaving OTP verification to 30 September when a director is abroad"
    ],
    references: ["Rule 12A, Companies (Appointment and Qualification of Directors) Rules, 2014"]
  },

  /* ================================================================ */
  /* Event-driven filings                                              */
  /* ================================================================ */

  "INC-20A": {
    whyItMatters:
      "Until this declaration is filed the company legally cannot commence business or borrow — every contract and every drawdown before it is made without capacity. It is the first hard gate of a new company's life.",
    consequenceOfDefault:
      "₹50,000 penalty on the company and ₹1,000 a day on every officer in default (capped at ₹1,00,000). Beyond 180 days the Registrar may conclude the company is not carrying on business and strike the name off under s.248(1)(d) — the default escalates from a fee to an existential problem.",
    prerequisites: [
      "Every subscriber has actually paid for the shares agreed in the memorandum — verified against the bank statement, not assumed",
      "The company's bank account opened and the subscription money credited to it",
      "Registered office verification in order (INC-22 filed where the address was not in the incorporation form)"
    ],
    steps: [
      {
        title: "Collect the subscription money",
        detail: "Chase every subscriber until the full memorandum amount is in the company's own account. Part payment does not open the gate.",
        produces: "Bank statement showing each subscriber's credit"
      },
      {
        title: "File the declaration within 180 days of incorporation",
        detail: "A director declares the money is received; attach the bank statement evidencing the credits. Where a sectoral regulator's approval is needed (RBI, IRDAI), attach that too.",
        produces: "SRN"
      },
      {
        title: "Only then commence business and borrowing",
        detail: "Board minutes authorising commencement of operations or any borrowing should postdate the filing — that ordering is what a diligence review checks.",
        produces: "Clean commencement trail"
      }
    ],
    attachments: ["Bank statement evidencing receipt of subscription money", "Sectoral regulator approval, where the company's business requires one"],
    whoSigns: "A director, with certification by a practising CS, CA or CMA — certification is mandatory for this form regardless of company size.",
    commonMistakes: [
      "Commencing operations or signing loan documents before filing, on the assumption the declaration is a formality",
      "Filing on the strength of journal entries rather than actual bank credits from each subscriber",
      "Missing that cash subscription without a banking trail cannot support the declaration"
    ],
    references: ["s.10A, Companies Act, 2013", "Rule 23A, Companies (Incorporation) Rules, 2014", "s.248(1)(d)"]
  },

  "DIR-12": {
    whyItMatters:
      "The register of directors the world relies on is the Registrar's, not the company's. Until DIR-12 is filed the appointment or cessation is invisible — the new director cannot sign e-forms for the company, and a resigned director keeps appearing as accountable for it.",
    consequenceOfDefault:
      "The s.403 additional fee ladder on the late form, and under s.172 a penalty of ₹50,000 on the company and every officer in default, plus ₹500 a day continuing (capped at ₹3,00,000 for the company and ₹1,00,000 per officer). A resigned director left on the record stays exposed to every default that follows.",
    prerequisites: [
      "For an appointment: board or general meeting resolution passed; DIR-2 consent and DIR-8 non-disqualification declaration in hand; the appointee's DIN active and KYC current",
      "For a cessation: the resignation notice with its received date on record, or the general meeting removal resolution",
      "Where a private company's articles require it, any special procedure in the articles followed"
    ],
    steps: [
      {
        title: "Pass the resolution and paper the appointment",
        detail:
          "Board resolution for an additional director (regularised at the next AGM), general meeting resolution for a full appointment. Collect DIR-2 and DIR-8 dated on or before the appointment.",
        produces: "Resolution, DIR-2, DIR-8"
      },
      {
        title: "File within 30 days",
        detail: "One form can cover appointment and cessation together. The 30 days run from the appointment date or, for a resignation, from the company's receipt of the notice.",
        produces: "SRN"
      },
      {
        title: "Write up the internal registers",
        detail: "Enter the change in the register of directors and KMP under s.170 and update the MBP-4 register where interests were disclosed.",
        produces: "Updated s.170 register"
      }
    ],
    attachments: [
      "Board or general meeting resolution",
      "DIR-2 consent to act (appointment)",
      "Resignation notice and its acknowledgement (cessation)",
      "Interest in other entities, where disclosed"
    ],
    whoSigns: "A continuing director or the CS with an active DSC — not the incoming director; certified by a practising professional.",
    commonMistakes: [
      "Counting 30 days from the resignation letter's date rather than the date the company received it",
      "Filing appointment forms signed by the newly appointed director, whose authority the Registrar does not yet recognise",
      "Forgetting the s.170 internal register after the e-filing is done"
    ],
    references: ["s.152(5), s.168 and s.170(2)", "Rules 15, 17 and 18, Companies (Appointment and Qualification of Directors) Rules, 2014", "s.172"]
  },

  "ADT-1": {
    whyItMatters:
      "ADT-1 perfects the auditor's appointment on the public record. Without it the auditor's standing to sign the accounts is open to question, and the next AOC-4 — which names the auditor — sits on an unrecorded appointment.",
    consequenceOfDefault:
      "The s.403 additional fee ladder, and the general s.147(1) contravention exposure for Chapter X — a fine on the company of ₹25,000 to ₹5,00,000 and on every officer in default of ₹10,000 to ₹1,00,000.",
    prerequisites: [
      "The auditor's written consent and the s.141 eligibility certificate obtained BEFORE the appointment is made at the meeting",
      "The appointment resolution passed — members at the AGM for a s.139(1) appointment, Board within 30 days for a casual vacancy (with member approval inside three months where the vacancy arose from resignation)",
      "The auditor's firm registration number and membership details verified"
    ],
    steps: [
      {
        title: "Collect consent and the eligibility certificate first",
        detail: "s.139(1) makes the appointment conditional on written consent and a certificate that the s.141 limits and disqualifications are not attracted. Dated before the meeting, kept on file.",
        produces: "Consent letter and s.141 certificate"
      },
      {
        title: "Pass the appointment resolution",
        detail: "Ordinary resolution at the AGM for the five-year term. Note the 2017 removal of annual ratification — the term runs without it.",
        produces: "Certified resolution"
      },
      {
        title: "File within 15 days of the meeting",
        detail: "Fifteen days, not thirty — this is the shortest recurring clock in the calendar and the easiest to miss in AGM week.",
        produces: "SRN"
      }
    ],
    attachments: ["Auditor's written consent", "Eligibility certificate under s.141", "Certified copy of the appointment resolution", "Intimation letter to the auditor"],
    whoSigns: "A director or the CS with an active DSC; certified by a practising professional except for an OPC or small company.",
    commonMistakes: [
      "Treating the clock as 30 days like most event filings — ADT-1 runs on 15",
      "Dating the consent and eligibility certificate after the AGM, which inverts the statutory order",
      "Not filing for a first auditor on the view it is exempt, then having no record when the first AGM appointment comes around — filing is the safer practice either way"
    ],
    references: ["s.139(1), Companies Act, 2013", "Rule 4(2), Companies (Audit and Auditors) Rules, 2014", "s.147(1)"]
  },

  "CHG-1": {
    whyItMatters:
      "Registration is what makes the charge real against third parties. The lender's security, the company's borrowing record and every future creditor's priority all hang on this one filing landing inside the window.",
    consequenceOfDefault:
      "This deadline hardens twice: 30 days at normal fee, 60 on additional fee, 120 on additional plus ad valorem fee — and beyond 120 days the Registrar cannot register the charge at all; only Central Government condonation under s.87 in CHG-8 remains. An unregistered charge is void against the liquidator and other creditors under s.77(3): in insolvency the lender ranks unsecured, which is a relationship-ending outcome. s.86 adds penalties — ₹5,00,000 on the company and ₹50,000 on every officer in default.",
    prerequisites: [
      "The instrument creating the charge executed — the deed, sanction letter and security documents",
      "The charge holder's particulars and the amount secured confirmed in writing",
      "Board resolution authorising the borrowing and creation of security (and s.180(1)(a)/(c) special resolution where limits are crossed)"
    ],
    steps: [
      {
        title: "Assemble the instrument and particulars",
        detail: "The form is verified against the instrument itself: date of creation, amount secured, property charged, and the holder's details must match the deed exactly.",
        produces: "Instrument pack"
      },
      {
        title: "File within 30 days at normal fee",
        detail:
          "Both the company and the charge holder sign. If 30 slips, 31–60 costs the additional fee; 61–120 adds an ad valorem fee on the amount secured; each band needs no separate condonation, but 120 is a wall.",
        produces: "SRN and certificate of registration in CHG-2"
      },
      {
        title: "Write up the charge register",
        detail: "Enter the charge in CHG-7 with the instrument preserved, and diarise the eventual satisfaction filing (CHG-4, 30 days from repayment).",
        produces: "Updated CHG-7 register"
      }
    ],
    attachments: ["The instrument creating or evidencing the charge", "Particulars of the property charged", "Charge holder's signature on the form"],
    whoSigns: "The company (director or CS with DSC) AND the charge holder — the lender's counter-signature is mandatory and takes coordination time.",
    commonMistakes: [
      "Leaving the lender's counter-signature to the last days of the window",
      "Measuring the 30 days from the loan disbursement instead of the date the charge instrument was created",
      "Missing modification filings when facilities are enhanced or security topped up — every modification restarts a CHG-1 clock",
      "Assuming condonation is routine past 120 days; s.87 relief is discretionary and slow"
    ],
    references: ["s.77, s.86 and s.87, Companies Act, 2013", "Rule 3, Companies (Registration of Charges) Rules, 2014", "s.77(3)"]
  },

  "CHG-4": {
    whyItMatters:
      "Satisfaction is the mirror of registration: until CHG-4 is filed the public record shows the company still encumbered. A satisfied charge left on the register blocks clean title in the next financing round and is a standard adverse finding in any due diligence.",
    consequenceOfDefault:
      "Thirty days from satisfaction at normal fee, extendable to 300 days on additional fee; beyond 300 days only s.87 condonation can record it. Meanwhile every search against the company shows security that no longer exists.",
    prerequisites: [
      "The debt actually repaid or satisfied in full",
      "The charge holder's no-objection or satisfaction letter in hand — the Registrar issues notice to the holder unless their signature is on the form"
    ],
    steps: [
      {
        title: "Obtain the lender's confirmation",
        detail: "A satisfaction letter or NOC from the charge holder, ideally with their counter-signature on the form itself, which avoids the show-cause notice cycle.",
        produces: "Satisfaction letter / NOC"
      },
      {
        title: "File within 30 days of satisfaction",
        detail: "The clock runs from the date of payment or satisfaction in full, not from the date the NOC arrives — chase the lender, the delay is still the company's.",
        produces: "SRN and memorandum of satisfaction in CHG-5"
      },
      {
        title: "Close the entry in the charge register",
        detail: "Record the satisfaction in CHG-7 against the original entry.",
        produces: "Closed CHG-7 entry"
      }
    ],
    attachments: ["Letter of the charge holder confirming satisfaction", "Bank statement or receipt evidencing final payment, where asked"],
    whoSigns: "The company; the charge holder's signature on the form dispenses with the Registrar's notice to the holder.",
    commonMistakes: [
      "Waiting for the lender's NOC before worrying about the clock that started on the repayment date",
      "Treating a facility repaid and re-drawn as satisfied — a running facility is not satisfaction",
      "Leaving old satisfied charges unfiled for years and meeting them all in the next financing's CP list"
    ],
    references: ["s.82, Companies Act, 2013", "Rule 8, Companies (Registration of Charges) Rules, 2014", "s.87"]
  },

  "MGT-14": {
    whyItMatters:
      "MGT-14 puts the company's key decisions — special resolutions, and the s.179(3) board powers for a public company — on the public record. Registrations that depend on the resolution (a charge, an altered object clause, a rights issue) trace back to this filing.",
    consequenceOfDefault:
      "s.117(2) is one of the heavier filing penalties: ₹10,000 plus ₹100 a day continuing on the company (capped at ₹2,00,000) and ₹10,000 plus ₹100 a day on every officer in default including a liquidator (capped at ₹50,000). A missed MGT-14 also surfaces later as a defect in whatever the resolution authorised.",
    prerequisites: [
      "The resolution actually passed — special resolution at a general meeting with the s.102 explanatory statement, or board resolution on a s.179(3) matter",
      "Where the resolution alters the memorandum or articles, the altered document ready to attach",
      "Clarity on the private-company exemption: private companies do NOT file s.179(3) board resolutions (notification of 5 June 2015); they DO file special resolutions"
    ],
    steps: [
      {
        title: "Certify the resolution and explanatory statement",
        detail: "A true copy of the resolution with the s.102 statement, certified by a director or the CS.",
        produces: "Certified resolution set"
      },
      {
        title: "File within 30 days of passing",
        detail: "Attach the altered memorandum or articles where the resolution changes them — the alteration is not effective on the record until registered.",
        produces: "SRN"
      },
      {
        title: "Chain the dependent filings",
        detail: "A special resolution often anchors something else — SH-7 for capital, INC-22/INC-23 for an office shift. File MGT-14 first so the dependent form can cite its SRN.",
        produces: "SRN cross-referenced in dependent filings"
      }
    ],
    attachments: ["Certified copy of the resolution", "Explanatory statement under s.102", "Altered memorandum and/or articles, where altered"],
    whoSigns: "A director or the CS with an active DSC; certified by a practising professional.",
    commonMistakes: [
      "A private company filing s.179(3) board resolutions it is exempt from — or a public company assuming the same exemption applies to it",
      "Forgetting the altered articles attachment, which leaves the alteration unregistered",
      "Filing the dependent form (SH-7, INC-22) first and having it queried for the missing MGT-14 SRN"
    ],
    references: ["s.117, Companies Act, 2013", "s.179(3) and Rule 8, Companies (Meetings of Board and its Powers) Rules, 2014", "Notification G.S.R. 464(E) dated 5 June 2015"]
  },

  "PAS-3": {
    whyItMatters:
      "The return of allotment is what turns an allotment into registered capital. The company's paid-up capital on the public record — the figure every fee, threshold and diligence check reads — moves only when PAS-3 is filed. For a private placement, the money raised is legally frozen until it is.",
    consequenceOfDefault:
      "The s.403 additional fee ladder on the late return. For a private placement the consequence is sharper: s.42(8) requires the return within fifteen days of allotment, and under s.42(9) failure attracts ₹1,000 a day (capped at ₹25,00,000) — and the company cannot utilise the application money until the return is filed.",
    prerequisites: [
      "Allotment actually made by board resolution within 60 days of receiving application money (private placement), failing which the money must be refunded",
      "The complete list of allottees with their holdings and consideration compiled",
      "Valuation report in hand where shares were issued for consideration other than cash or at a premium under s.62(1)(c)"
    ],
    steps: [
      {
        title: "Pass the allotment resolution",
        detail: "The board allots against the applications and the resolution records the allottees, the consideration and the class of shares.",
        produces: "Allotment resolution"
      },
      {
        title: "File the return — 15 days for a private placement, 30 otherwise",
        detail: "Attach the full allottee list. For non-cash consideration attach the contract of transfer or a complete particulars statement, plus the valuation report.",
        produces: "SRN"
      },
      {
        title: "Deliver certificates and write up the registers",
        detail: "Share certificates within two months of allotment under s.56(4)(b), stamped at the State rate; enter the allottees in the register of members.",
        produces: "Issued certificates and updated MGT-1"
      }
    ],
    attachments: [
      "List of allottees with address, occupation and shares allotted",
      "Board resolution of allotment",
      "Valuation report, where consideration is other than cash or a premium is priced",
      "Contract of transfer for non-cash consideration"
    ],
    whoSigns: "A director or the CS with an active DSC; certified by a practising professional.",
    commonMistakes: [
      "Using the 30-day clock for a private placement allotment that s.42(8) puts on 15 days",
      "Spending private placement money before the return is filed — s.42(4) forbids utilisation until then",
      "Letting the 60-day allotment window from receipt of money lapse, which converts the money into a deemed deposit refund problem",
      "Missing the separate two-month share certificate clock that runs regardless of the filing"
    ],
    references: ["s.39(4) and s.42(8), Companies Act, 2013", "Rule 12, Companies (Prospectus and Allotment of Securities) Rules, 2014", "s.56(4)(b)"]
  },

  /* ================================================================ */
  /* Governance duties (no e-form)                                     */
  /* ================================================================ */

  agm: {
    whyItMatters:
      "The AGM is the hinge of the whole annual cycle: accounts are adopted at it, the auditor's term runs to it, dividends are declared at it, and the AOC-4 and MGT-7 clocks both start from it. Miss the AGM and every downstream date detaches from reality.",
    consequenceOfDefault:
      "Default in holding the AGM attracts s.99 — a fine up to ₹1,00,000 on the company and every officer in default, plus ₹5,000 a day while the default continues. Only the Registrar can extend the date (by up to three months, first AGM excepted, on an application made before the due date) and only the Tribunal under s.97 can direct a meeting once it is missed.",
    prerequisites: [
      "Audited financial statements and the Board's report ready — the notice cannot meaningfully issue without them",
      "The s.96 window computed: within six months of the financial year end, within fifteen months of the previous AGM, whichever is earlier; nine months from year end for a first AGM",
      "Notice list current: members, legal representatives of deceased members, auditor, and every director"
    ],
    steps: [
      {
        title: "Fix the date inside the statutory window",
        detail: "Business hours (9am–6pm), not a national holiday, at the registered office or another place within the same city — s.96(2). Work back 21 clear days for the notice.",
        produces: "Board resolution convening the AGM"
      },
      {
        title: "Issue 21 clear days' notice",
        detail:
          "Clear days exclude both the date of service and the meeting date, and service by post adds 48 hours. The notice states the business; special business carries a s.102 explanatory statement. Shorter notice needs consent of 95% of the members entitled to vote.",
        produces: "AGM notice with agenda and explanatory statement"
      },
      {
        title: "Circulate the financial statements",
        detail: "s.136 gives members the statements at least 21 days before the meeting — align this with the notice so one dispatch does both.",
        produces: "Proof of dispatch"
      },
      {
        title: "Hold the meeting with quorum and record it",
        detail:
          "s.103 quorum for a private company is two members present; for a public company it scales 5/15/30 with membership. Take the attendance register, pass the ordinary business, and enter signed minutes within 30 days under s.118.",
        produces: "Signed minutes and attendance register"
      }
    ],
    attachments: [],
    whoSigns: "The notice goes out under the authority of the Board, signed by the CS or an authorised director; the chairman signs the minutes.",
    commonMistakes: [
      "Counting 21 calendar days instead of 21 clear days plus 48 hours for postal service",
      "Testing only the six-months-from-year-end limb and missing the fifteen-months-from-last-AGM ceiling, which often bites first",
      "Discovering after the due date that the Registrar's extension power only exists before it",
      "Holding the meeting but never entering signed minutes, which leaves the adoption of accounts unprovable"
    ],
    references: ["s.96, s.97, s.99, s.101, s.102, s.103, s.118 and s.136, Companies Act, 2013"]
  },

  "mbp-1": {
    whyItMatters:
      "MBP-1 is how the board knows which chairs its members cannot sit in. Every related-party control in the Act — s.184 interested-director abstention, s.188 contract approval, the MBP-4 register — starts from this one disclosure taken at the first board meeting of the year.",
    consequenceOfDefault:
      "A director who fails to disclose is liable to a penalty of ₹1,00,000 under s.184(4) — and far worse, participation in a contract while interested and undisclosed makes the contract voidable at the company's option and can vacate the director's office under s.167(1)(c).",
    prerequisites: [
      "A current list of every director's directorships, memberships and shareholdings collected before the first board meeting of the financial year",
      "The first board meeting of the year scheduled — the disclosure belongs on its agenda as a standing first item"
    ],
    steps: [
      {
        title: "Collect MBP-1 from every director",
        detail:
          "Each director lists every company, body corporate, firm and association in which they are interested, with the nature of interest. A fresh MBP-1 is needed whenever the interests change during the year, not just annually.",
        produces: "Signed MBP-1 per director"
      },
      {
        title: "Table the disclosures at the first board meeting",
        detail: "The board takes note by resolution; the minutes record that disclosures under s.184(1) were received and noted.",
        produces: "Board minutes noting the disclosures"
      },
      {
        title: "Enter the interests in MBP-4",
        detail: "The register of contracts and arrangements in which directors are interested is written up within seven days and signed at the next board meeting.",
        produces: "Updated MBP-4 register"
      }
    ],
    attachments: [],
    whoSigns: "Each director signs their own MBP-1; the CS captures them in the minutes and the MBP-4 register.",
    commonMistakes: [
      "Collecting MBP-1 once a year and missing the duty to refresh it when an interest changes mid-year",
      "Filing the forms away without entering MBP-4, which is the register an inspection actually opens",
      "Treating shareholding below 2% as not worth disclosing — the s.184(1) general disclosure has no de minimis"
    ],
    references: ["s.184(1) and s.184(4), Companies Act, 2013", "Rule 9, Companies (Meetings of Board and its Powers) Rules, 2014", "s.167(1)(c)", "s.189"]
  },

  "dir-8": {
    whyItMatters:
      "DIR-8 is the board's annual proof that none of its members has tripped a s.164 disqualification — unfiled accounts elsewhere, an unpaid call, a conviction. It protects every act of the board from the argument that a disqualified director participated.",
    consequenceOfDefault:
      "A director who acts while disqualified faces s.167 office vacation, and s.159 punishment exposure. For the company, board acts with a disqualified participant invite challenge — the declaration is the cheap insurance against that.",
    prerequisites: [
      "Each director's confirmation of their other directorships and the filing status of those companies — the s.164(2) limb turns on defaults in OTHER companies",
      "The first board meeting of the year scheduled, alongside the MBP-1 collection"
    ],
    steps: [
      {
        title: "Collect DIR-8 from every director",
        detail:
          "Each director declares they are not disqualified under s.164(1) — the personal grounds — and discloses the s.164(2) position of every company where they serve: three years' unfiled accounts or returns, or a year's default on deposits or debenture redemption.",
        produces: "Signed DIR-8 per director"
      },
      {
        title: "Have the board take note",
        detail: "Table with the MBP-1 disclosures at the first board meeting of the year; the minutes record receipt.",
        produces: "Board minutes noting the declarations"
      }
    ],
    attachments: [],
    whoSigns: "Each director signs their own declaration; the CS files them with the statutory records.",
    commonMistakes: [
      "Treating DIR-8 as a formality without actually checking the MCA filing status of the directors' other companies",
      "Collecting it only at appointment and not at the start of every financial year",
      "Missing that a director disqualified through another company's default vacates office in all companies except the defaulting one"
    ],
    references: ["s.164(2), Companies Act, 2013", "Rule 14, Companies (Appointment and Qualification of Directors) Rules, 2014", "s.167(1)(a)"]
  },

  "board-report": {
    whyItMatters:
      "The Board's report is the directors' own account of the year — the one document where the board speaks in its own voice and takes responsibility for the accounts, the controls and the law. It is circulated to every member, filed publicly with AOC-4, and quoted back in every dispute about what the board knew.",
    consequenceOfDefault:
      "s.134(8): a penalty of ₹3,00,000 on the company and ₹50,000 on every officer in default. A defective report also infects AOC-4 — the filing is incomplete without a compliant report attached.",
    prerequisites: [
      "Audited financial statements finalised — the report is built on them",
      "The year's returns from the other engines in hand: extract of the annual return web link, number of board meetings, CSR report where applicable, secretarial audit report in MR-3 where applicable, AOC-2 for related party contracts",
      "Conservation of energy, technology absorption and foreign exchange particulars collected from operations"
    ],
    steps: [
      {
        title: "Assemble the s.134(3) contents checklist",
        detail:
          "Work the clauses one by one: annual return web address, meetings of the board, directors' responsibility statement, auditor and secretarial-audit qualifications with the board's explanations, loans and investments under s.186, AOC-2, state of affairs, dividend, reserves, material post-balance-sheet events, risk policy, CSR, and the energy/technology/forex particulars.",
        produces: "Clause-complete draft report"
      },
      {
        title: "Draft the directors' responsibility statement",
        detail:
          "s.134(5) verbatim heads: applicable standards followed, prudent policies, asset safeguarding, going concern, internal financial controls (listed companies), and compliance systems. This is the paragraph regulators read first.",
        produces: "s.134(5) statement"
      },
      {
        title: "Approve at a board meeting and sign",
        detail: "Approved by the board and signed by the chairperson if authorised, otherwise by at least two directors one of whom is the managing director.",
        produces: "Signed Board's report"
      },
      {
        title: "Circulate with the accounts and file with AOC-4",
        detail: "Goes to members with the financial statements 21 days before the AGM under s.136 and is attached to AOC-4.",
        produces: "Circulated and filed report"
      }
    ],
    attachments: [],
    whoSigns: "Chairperson where authorised by the board; otherwise two directors, one being the managing director where there is one.",
    commonMistakes: [
      "Reusing last year's report and missing a newly-triggered clause — CSR crossing the threshold, a first secretarial audit, new loans under s.186",
      "Leaving auditor qualifications unexplained; s.134(3)(f) demands the board's response to each, not an acknowledgement",
      "Signing by any two directors when a managing director exists and must be one of the two"
    ],
    references: ["s.134, Companies Act, 2013", "s.136(1)", "Rule 8, Companies (Accounts) Rules, 2014"]
  },

  "cfo-sign-financials": {
    whyItMatters:
      "The CFO's signature is the Act's named finance attestation. s.134(1) puts it on the face of the financial statements wherever a CFO is appointed, and s.137(3) puts the officer-side penalty for a missed AOC-4 on the managing director and the CFO by name. Banks, auditors and the Registrar all read that signature as the person who will answer for the numbers.",
    consequenceOfDefault:
      "Without the CFO's signature the statements are not signed as s.134(1) requires, so AOC-4 cannot honestly be filed. s.137(3) then names the CFO as the officer in default: ₹10,000 plus ₹100 a day, capped at ₹50,000. Separately, s.128(6) puts a ₹50,000 penalty on the CFO for a failure to keep books of account. A false statement in those accounts is s.448.",
    prerequisites: [
      "Audited financial statements (and consolidated statements where s.129(3) applies) approved by the Board",
      "A Chief Financial Officer in office — the duty follows the appointment, including a voluntary one below the s.203 threshold",
      "The Company Secretary's signature in hand as well, where a CS is appointed"
    ],
    steps: [
      {
        title: "Get the Board's approval of the statements",
        detail:
          "s.134(1) is a sequence: the Board approves first, then the authorised directors, the CEO if a director, the CFO and the CS sign. Signing before the board meeting is the wrong order.",
        produces: "Board resolution approving the financial statements"
      },
      {
        title: "Obtain the CFO's signature under s.134(1)",
        detail:
          "The CFO signs the standalone statements and, where they are prepared, the consolidated statements. The CS signs at the same sitting where one is appointed. Keep the signed originals with the board papers — they are what the auditor and the AOC-4 attachment rest on.",
        produces: "Financial statements signed by the CFO (and CS where appointed)"
      },
      {
        title: "File with AOC-4",
        detail:
          "The signed statements go out to members 21 days before the AGM under s.136 and are attached to AOC-4. The CFO remains the named officer in default if that filing slips.",
        produces: "Signed statements circulated and attached to AOC-4"
      }
    ],
    attachments: [],
    whoSigns: "The Chief Financial Officer, together with the directors required by s.134(1) and the Company Secretary where appointed.",
    commonMistakes: [
      "Treating the CFO's signature as optional on a private company because s.203 did not mandate the office — s.134(1) is 'wherever they are appointed'",
      "Having the directors sign and filing AOC-4 while the CFO's signature is still outstanding",
      "Signing the standalone statements and forgetting the consolidated set where s.129(3) applies"
    ],
    references: ["s.134(1), Companies Act, 2013", "s.137(3)", "s.128(6)", "s.448"]
  },

  "first-board-meeting": {
    whyItMatters:
      "The first board meeting is where the company actually becomes operable: the first auditor, the bank account, the registered office, the share certificates and the statutory registers all start here. Everything a diligence review asks for from year one traces to this meeting's minutes.",
    consequenceOfDefault:
      "s.173(1) gives 30 days; default lands in s.173(4) — ₹25,000 on every officer whose duty it was to convene it. The practical cost is worse: no auditor, no banking authority and no certificates until the meeting happens.",
    prerequisites: [
      "Certificate of incorporation received and the CIN on hand",
      "Directors' DINs and DSCs in order",
      "First auditor identified and their consent in principle obtained, so the s.139(6) appointment can be made at the meeting"
    ],
    steps: [
      {
        title: "Convene within 30 days of incorporation",
        detail: "Notice under s.173(3) to every director; the agenda is standard: note incorporation, adopt the registered office, appoint the first auditor, authorise the bank account, note subscribers' shares, fix the financial year and authorise statutory registers.",
        produces: "Notice and agenda"
      },
      {
        title: "Hold and minute the meeting",
        detail: "Quorum under s.174 (one-third or two, whichever is higher). Enter signed minutes within 30 days under s.118.",
        produces: "Signed minutes"
      },
      {
        title: "Execute the meeting's decisions",
        detail: "Open the bank account, issue the share certificates within two months of incorporation under s.56(4)(a), and open the statutory registers.",
        produces: "Bank account, certificates, registers"
      }
    ],
    attachments: [],
    whoSigns: "The chairman signs the minutes; the CS or a director issues the notice.",
    commonMistakes: [
      "Holding the meeting on paper without appointing the first auditor, leaving the s.139(6) 30-day window to lapse to the members",
      "Forgetting the share-certificate clock that runs from incorporation, not from the meeting",
      "No notice trail — even a first meeting needs s.173(3) notice to every director"
    ],
    references: ["s.173(1), Companies Act, 2013", "s.139(6)", "s.56(4)(a)", "s.118"]
  },

  "first-auditor": {
    whyItMatters:
      "Until the first auditor exists, the company has nobody to audit its first accounts and the entire first-year reporting chain has no anchor. The Board's 30-day power is the clean path; missing it pushes the appointment to the members and starts the relationship with a procedural default.",
    consequenceOfDefault:
      "The Board's power lapses at 30 days and the members must appoint within 90 days at an EGM — the company limps auditor-less in between. Chapter X defaults generally sit in s.147's fine range for the company and officers.",
    prerequisites: [
      "An eligible auditor identified — s.141 eligibility, not disqualified, within the s.141(3)(g) audit limit",
      "The auditor's written consent and eligibility certificate in hand before the board meeting"
    ],
    steps: [
      {
        title: "Obtain consent and the s.141 certificate",
        detail: "Written consent and the certificate of eligibility come first; the appointment resolution recites them.",
        produces: "Consent and eligibility certificate"
      },
      {
        title: "Appoint by board resolution within 30 days of registration",
        detail: "The first auditor holds office until the conclusion of the first AGM, where the members make the five-year s.139(1) appointment.",
        produces: "Board resolution of appointment"
      },
      {
        title: "Intimate the auditor and consider ADT-1",
        detail: "ADT-1 is not mandatory for a Board-appointed first auditor, but filing it puts the appointment on the public record and is the safer practice.",
        produces: "Intimation letter, and SRN where ADT-1 is filed"
      }
    ],
    attachments: [],
    whoSigns: "The board resolution under the chairman's signature; the intimation letter from the CS or a director.",
    commonMistakes: [
      "Letting the 30 days lapse and not realising the power has moved to the members in general meeting",
      "Appointing a firm that is over the s.141(3)(g) twenty-company ceiling",
      "Skipping ADT-1 entirely and having no public record of who audits the first accounts"
    ],
    references: ["s.139(6), Companies Act, 2013", "s.141", "s.147"]
  }
};

/** Every key with a playbook — exported for coverage tests and the reference screen. */
export const PLAYBOOK_KEYS = Object.keys(PLAYBOOKS);

/**
 * Look up the playbook for an obligation's `guidanceKey`. Null where no playbook exists —
 * the caller falls back to the obligation's own description, so coverage can grow
 * incrementally without ever breaking a screen.
 */
export function getPlaybook(guidanceKey: string | null | undefined): ObligationPlaybook | null {
  if (!guidanceKey) return null;
  const entry = PLAYBOOKS[guidanceKey];
  return entry ? { key: guidanceKey, ...entry } : null;
}

/**
 * Fold recorded step ticks onto a playbook. Ticks are stored by step index, and a playbook
 * edit can shorten the method — indices past the current step count are DROPPED from both
 * the count and the returned set, so a stale tick can neither inflate the percentage nor
 * mark a step that no longer exists.
 */
export function playbookStepProgress(
  playbook: ObligationPlaybook,
  completedStepIndices: number[]
): { done: Set<number>; doneCount: number; totalSteps: number; pct: number } {
  const total = playbook.steps.length;
  const done = new Set(completedStepIndices.filter((i) => Number.isInteger(i) && i >= 0 && i < total));
  return {
    done,
    doneCount: done.size,
    totalSteps: total,
    pct: total === 0 ? 0 : Math.round((done.size / total) * 100)
  };
}

/**
 * The next unticked step the practitioner should do. Null once every step is done —
 * the remaining work is to file, not to read the method again.
 */
export function nextOpenStepIndex(
  playbook: ObligationPlaybook,
  completedStepIndices: number[]
): number | null {
  const { done, totalSteps } = playbookStepProgress(playbook, completedStepIndices);
  for (let i = 0; i < totalSteps; i++) {
    if (!done.has(i)) return i;
  }
  return null;
}
