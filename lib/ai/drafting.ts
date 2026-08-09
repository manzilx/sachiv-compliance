/**
 * Secretarial drafting.
 *
 * Every document type has a deterministic template built from the company file, so the
 * output is correct and usable with no model at all. Where a key is configured, the model
 * is given the same template as a skeleton plus the company file, and asked to complete
 * it — it fills in language, never dates or figures.
 */

import { formatInr } from "@/lib/companies-act/classification";
import { addDays, latestNoticeDate, todayIso } from "@/lib/companies-act/dates";
import { boardQuorum, generalMeetingQuorum } from "@/lib/companies-act/meetings";
import { AI_TIMEOUT_MS, CS_SYSTEM_PROMPT, aiConfig, getClient, isAiConfigured } from "@/lib/ai/client";
import { buildCompanyFile } from "@/lib/ai/context";
import type { CompanyContext } from "@/lib/repository";
import type { DocumentType } from "@/lib/document-types";

export { DOCUMENT_TYPES, type DocumentType } from "@/lib/document-types";

export interface DraftInput {
  context: CompanyContext;
  documentType: DocumentType;
  /** Subject of the resolution, or the business for the meeting. */
  subject: string;
  /** Meeting date where the document relates to a meeting. */
  meetingDate?: string;
  /** Any extra facts the drafter should work in. */
  facts?: string;
}

function letterhead(context: CompanyContext): string[] {
  const { company } = context;
  return [
    `**${company.name.toUpperCase()}**`,
    `*CIN: ${company.cin}*`,
    `*Registered office: ${company.registeredOfficeCity}, ${company.registeredOfficeState}*`,
    ""
  ];
}

function boardMeetingNotice(input: DraftInput): string {
  const { context, subject, meetingDate } = input;
  const date = meetingDate || addDays(todayIso(), 10);
  const noticeDate = latestNoticeDate(date, 7);
  const strength = context.directors.filter((d) => !d.cessationDate).length;

  return [
    ...letterhead(context),
    `**NOTICE OF MEETING OF THE BOARD OF DIRECTORS**`,
    "",
    `Date of notice: **${noticeDate}** (or earlier)`,
    "",
    "To,",
    ...context.directors.filter((d) => !d.cessationDate).map((d) => `${d.name} (DIN ${d.din})`),
    "",
    `Notice is hereby given under **section 173(3)** of the Companies Act, 2013 that a meeting of the Board of Directors of the Company will be held on **${date}** at the registered office of the Company, to transact the business set out in the agenda below.`,
    "",
    "**AGENDA**",
    "1. To grant leave of absence, if any.",
    "2. To take note of the disclosures of interest received in Form MBP-1 under section 184(1) and the declarations in Form DIR-8 under section 164(2), and to record them in the register maintained under section 189.",
    ...(subject ? [`3. ${subject}`] : ["3. [Insert the substantive business.]"]),
    "4. To confirm the minutes of the previous meeting of the Board.",
    "5. Any other business with the permission of the Chair and the consent of the majority of the directors present.",
    "",
    `**Quorum**: ${boardQuorum(strength)} directors, being one-third of the total strength of ${strength} or two directors, whichever is higher (**section 174(1)**).`,
    "",
    "Directors who wish to participate through video conferencing or other audio-visual means are requested to intimate the Company at least three days in advance, in accordance with **Rule 3** of the Companies (Meetings of Board and its Powers) Rules, 2014. Matters listed in **Rule 4** may not be dealt with in a meeting held solely through such means.",
    "",
    "By order of the Board",
    "",
    "_______________________",
    "Company Secretary / Director",
    `Date: ${noticeDate}`,
    `Place: ${context.company.registeredOfficeCity}`
  ].join("\n");
}

function boardResolution(input: DraftInput): string {
  const { context, subject, meetingDate } = input;
  const date = meetingDate || todayIso();
  return [
    ...letterhead(context),
    "**CERTIFIED TRUE COPY OF THE RESOLUTION PASSED AT THE MEETING OF THE BOARD OF DIRECTORS**",
    "",
    `Held on **${date}** at the registered office of the Company.`,
    "",
    `**${subject ? subject.toUpperCase() : "[SUBJECT OF THE RESOLUTION]"}**`,
    "",
    `**“RESOLVED THAT** ${subject || "[operative words of the resolution]"}.`,
    "",
    `**RESOLVED FURTHER THAT** any one of the directors of the Company or the Company Secretary be and is hereby severally authorised to do all such acts, deeds, matters and things, to sign and file all such forms, returns and documents with the Registrar of Companies and any other authority, and to give such directions as may be necessary, proper or expedient to give effect to this resolution.”`,
    "",
    "//Certified True Copy//",
    `For **${context.company.name}**`,
    "",
    "_______________________",
    "Director",
    "DIN: ",
    `Date: ${date}`,
    `Place: ${context.company.registeredOfficeCity}`,
    "",
    "---",
    "",
    "**Filing note.** Where the Company is not a private company, a resolution on a matter listed in **section 179(3)** read with **Rule 8** of the Companies (Meetings of Board and its Powers) Rules, 2014 must be filed in **Form MGT-14 within 30 days** of being passed (**section 117(1)**). A private company is exempt from filing section 179(3) board resolutions by the notification dated 5 June 2015; a **special resolution** must still be filed in MGT-14 whatever the class of company."
  ].join("\n");
}

function agmNotice(input: DraftInput): string {
  const { context, subject, meetingDate } = input;
  const { company, snapshot } = context;
  const agmObligation = snapshot.statuses.find((o) => o.id.includes(":agm:"));
  const date = meetingDate || agmObligation?.dueDate || addDays(todayIso(), 30);
  const noticeDate = latestNoticeDate(date, 21);

  return [
    ...letterhead(context),
    "**NOTICE OF THE ANNUAL GENERAL MEETING**",
    "",
    `Notice is hereby given that the Annual General Meeting of the members of **${company.name}** will be held on **${date}** at the registered office of the Company at ${company.registeredOfficeCity}, ${company.registeredOfficeState}, to transact the following business.`,
    "",
    "**ORDINARY BUSINESS**",
    "1. To receive, consider and adopt the audited financial statements of the Company for the financial year, together with the reports of the Board of Directors and the Auditors thereon.",
    "2. To appoint a director in place of a director retiring by rotation who, being eligible, offers himself for re-appointment.",
    ...(company.companyClass === "public" ? ["3. To consider any other ordinary business set out in the agenda."] : []),
    "",
    "**SPECIAL BUSINESS**",
    subject ? `4. ${subject}` : "4. [Insert special business. An explanatory statement under section 102 must be annexed for every item of special business.]",
    "",
    "**NOTES**",
    `1. This notice is dated **${noticeDate}**, giving not less than **twenty-one clear days** as required by **section 101(1)**. Both the day of despatch and the day of the meeting are excluded in computing clear days. A meeting may be called at shorter notice with the consent of not less than **ninety-five per cent** of the members entitled to vote.`,
    "2. A member entitled to attend and vote is entitled to appoint a proxy to attend and vote instead of himself, and the proxy need not be a member. The instrument appointing a proxy must be deposited at the registered office not less than **forty-eight hours** before the meeting (**section 105**).",
    `3. The quorum for the meeting is **${generalMeetingQuorum(company, company.numberOfMembers)} members personally present** (**section 103(1)**), the Company being a ${company.companyClass} company with ${company.numberOfMembers} members.`,
    "4. An explanatory statement under **section 102** setting out the material facts concerning each item of special business is annexed.",
    "5. The register of members and the register of directors and key managerial personnel and their shareholding will be open for inspection at the meeting (**section 171**).",
    "6. A copy of the financial statements, the Board's report and the auditor's report is being sent to every member not less than **twenty-one days** before the meeting under **section 136(1)**.",
    "",
    "By order of the Board",
    "",
    "_______________________",
    "Company Secretary / Director",
    `Date: ${noticeDate}`,
    `Place: ${company.registeredOfficeCity}`
  ].join("\n");
}

function boardMinutes(input: DraftInput): string {
  const { context, subject, meetingDate } = input;
  const date = meetingDate || todayIso();
  const active = context.directors.filter((d) => !d.cessationDate);

  return [
    ...letterhead(context),
    `**MINUTES OF THE MEETING OF THE BOARD OF DIRECTORS HELD ON ${date.toUpperCase()}**`,
    "",
    `The meeting was held at the registered office of the Company at ${context.company.registeredOfficeCity} and commenced at [__:__] hours and concluded at [__:__] hours.`,
    "",
    "**DIRECTORS PRESENT**",
    ...active.map((d) => `- ${d.name} (DIN ${d.din}) — ${d.designation.replace(/-/g, " ")}`),
    "",
    "**IN ATTENDANCE**",
    "- [Company Secretary / invitees]",
    "",
    "**LEAVE OF ABSENCE**",
    "Leave of absence was granted to [__].",
    "",
    "**1. CHAIRPERSON**",
    "[__] took the Chair and, the requisite quorum under section 174(1) being present, called the meeting to order.",
    "",
    "**2. DISCLOSURES OF INTEREST**",
    "The Board noted the disclosures of interest received from the directors in **Form MBP-1** under **section 184(1)** and the declarations in **Form DIR-8** under **section 164(2)**, and directed that the particulars be entered in the register maintained under **section 189**.",
    "",
    "**3. CONFIRMATION OF PREVIOUS MINUTES**",
    "The minutes of the previous meeting of the Board, circulated to the directors, were confirmed and signed by the Chairperson.",
    "",
    `**4. ${subject ? subject.toUpperCase() : "[SUBSTANTIVE BUSINESS]"}**`,
    `The Chairperson placed before the Board ${subject || "[the matter]"}. After discussion, the Board passed the following resolution.`,
    "",
    `**“RESOLVED THAT** ${subject || "[operative words]"}.”`,
    "",
    "**5. VOTE OF THANKS**",
    "There being no other business, the meeting concluded with a vote of thanks to the Chair.",
    "",
    "_______________________",
    "Chairperson",
    `Date of entry in the minutes book: [on or before **${addDays(date, 30)}**]`,
    "",
    "---",
    "",
    `**Compliance note.** Minutes must be prepared, signed and entered in the minutes book within **thirty days** of the conclusion of the meeting — that is, by **${addDays(date, 30)}** (**section 118(1)**, read with Secretarial Standard SS-1, which is mandatory under section 118(10)). Default carries a penalty of **₹25,000** on the Company and **₹5,000** on every officer in default under **section 118(11)**. Draft minutes should be circulated to every director within fifteen days of the meeting.`
  ].join("\n");
}

function complianceStatusLetter(input: DraftInput): string {
  const { context } = input;
  const { company, snapshot } = context;
  const critical = snapshot.findings.filter((f) => f.severity === "critical" || f.severity === "high");

  return [
    ...letterhead(context),
    "**COMPLIANCE STATUS REPORT TO THE BOARD OF DIRECTORS**",
    "",
    `Date: **${todayIso()}** · Position as at **${snapshot.asOf}**`,
    "",
    "**1. SUMMARY**",
    `The Company's statutory compliance position is assessed at **${snapshot.healthScore} out of 100** (grade **${snapshot.healthGrade}**). There ${snapshot.overdue.length === 1 ? "is" : "are"} **${snapshot.overdue.length}** overdue obligation${snapshot.overdue.length === 1 ? "" : "s"} and **${snapshot.dueSoon.length}** falling due within the next thirty days.`,
    "",
    "**2. OVERDUE OBLIGATIONS**",
    snapshot.overdue.length
      ? snapshot.overdue
          .map(
            (o, i) =>
              `${i + 1}. **${o.formCode ?? "Governance duty"} — ${o.title}**. Due **${o.dueDate}**, now **${Math.abs(o.daysRemaining)} days** overdue. ${o.dueDateBasis}${
                o.exposure
                  ? ` Exposure: additional fee **${formatInr(o.exposure.additionalFeeInr)}**, penalty on the Company **${formatInr(o.exposure.companyPenaltyInr)}**, penalty on each officer in default **${formatInr(o.exposure.officerPenaltyInr)}**.`
                  : ""
              } [${o.citations.map((c) => c.provision).join(", ")}]`
          )
          .join("\n")
      : "None.",
    "",
    "**3. FALLING DUE WITHIN THIRTY DAYS**",
    snapshot.dueSoon.length
      ? snapshot.dueSoon.map((o, i) => `${i + 1}. **${o.formCode ?? "Governance duty"} — ${o.title}**. Due **${o.dueDate}** (${o.daysRemaining} days).`).join("\n")
      : "None.",
    "",
    "**4. GOVERNANCE FINDINGS**",
    critical.length ? critical.map((f, i) => `${i + 1}. **${f.title}** — ${f.detail} [${f.citations.map((c) => c.provision).join(", ")}]`).join("\n") : "None requiring the Board's attention.",
    "",
    "**5. AGGREGATE EXPOSURE**",
    `Additional fee under section 403: **${formatInr(snapshot.totalAdditionalFeeInr)}**. Penalty exposure on the Company: **${formatInr(snapshot.totalCompanyPenaltyInr)}**. Penalty exposure on each officer in default: **${formatInr(snapshot.totalOfficerPenaltyInr)}**. The additional fee is payable to the Registrar with the belated form; the penalty is separate and is adjudicated under the operative section.`,
    "",
    "**6. RECOMMENDATION**",
    "The Board is requested to note this report, authorise the filings listed at paragraph 2 without further delay, and record the reasons for the delay in the minutes.",
    "",
    "For **" + company.name + "**",
    "",
    "_______________________",
    "Company Secretary"
  ].join("\n");
}

function condonationBrief(input: DraftInput): string {
  const { context, subject, facts } = input;
  const outerLimitFindings = context.snapshot.findings.filter((f) => f.key.startsWith("outer-limit-"));

  return [
    ...letterhead(context),
    "**BRIEF FOR AN APPLICATION FOR CONDONATION OF DELAY**",
    "",
    `Date: **${todayIso()}**`,
    "",
    "**1. MATTER**",
    subject || "[Identify the filing and the period of delay.]",
    "",
    "**2. THE STATUTORY POSITION**",
    outerLimitFindings.length
      ? outerLimitFindings.map((f) => `- **${f.title}** — ${f.detail}`).join("\n")
      : "- Identify whether the delay has crossed an outer limit that the Registrar cannot condone, in which case an application to the Central Government is the only route.",
    "",
    "**3. THE ROUTE**",
    "- **Charges (sections 77 and 78).** Where a charge was not registered within the extended period, the application is to the **Central Government under section 87** in **Form CHG-8**, supported by an affidavit and the reasons for the delay. Registration relates back only from the date of registration; the charge remains void against the liquidator and other creditors under section 77(3) until then.",
    "- **Other filings (section 460).** Where an application or document was not filed within the prescribed time, the **Central Government may condone the delay under section 460** on the reasons being recorded in writing.",
    "- **Compounding (section 441).** Where the default is an offence punishable with fine only, it may be compounded by the Regional Director or the Tribunal depending on the amount, on an application in **Form GNL-1**.",
    "",
    "**4. FACTS RELIED ON**",
    facts || "[Set out the chronology: the date of the event, why the filing was not made in time, when the default was discovered, and the steps taken since.]",
    "",
    "**5. ANNEXURES**",
    "1. Certified copy of the board resolution authorising the application.",
    "2. Affidavit verifying the application.",
    "3. Copy of the instrument or document to which the delay relates.",
    "4. Chronology of events.",
    "",
    "For **" + context.company.name + "**",
    "",
    "_______________________",
    "Company Secretary"
  ].join("\n");
}

export function buildTemplate(input: DraftInput): string {
  switch (input.documentType) {
    case "board-meeting-notice":
      return boardMeetingNotice(input);
    case "board-resolution":
      return boardResolution(input);
    case "agm-notice":
      return agmNotice(input);
    case "board-minutes":
      return boardMinutes(input);
    case "compliance-status-letter":
      return complianceStatusLetter(input);
    case "condonation-brief":
      return condonationBrief(input);
  }
}

export interface DraftStream {
  /** Known before the first chunk: whether the model is in play at all. */
  mode: "live" | "offline";
  model: string;
  provider: string;
  /** The document text, in order. Offline mode yields once; live mode yields per token batch. */
  chunks: AsyncGenerator<string>;
}

function offlineTemplateText(template: string): string {
  return `${template}\n\n---\n\n*Offline mode — this is the deterministic template, complete and usable as it stands. Set \`DEEPSEEK_API_KEY\` in \`.env\` to have ${aiConfig.displayName} complete the drafting language over the same facts.*`;
}

function fallbackText(template: string, reason: string): string {
  // The template is a complete, usable document on its own — hand that back rather than fail.
  return `${template}\n\n---\n\n> **This is the deterministic template**, complete and usable as it stands. ${aiConfig.displayName} did not respond (${reason}), so the drafting language was not completed. Every citation, date and figure above is the computed one.`;
}

function buildDraftMessages(input: DraftInput, template: string) {
  return [
    { role: "system" as const, content: CS_SYSTEM_PROMPT },
    {
      role: "user" as const,
      content: [
        `COMPANY FILE\n${buildCompanyFile(input.context)}`,
        "",
        `TASK\nComplete the secretarial document below for this company. Fill in every square-bracketed placeholder that the company file lets you fill. Leave a placeholder in place, in square brackets, where the file genuinely does not contain the fact — never invent a name, a date, an amount or an SRN.`,
        "",
        `Subject / business: ${input.subject || "(not specified — infer from the company file and say what you assumed)"}`,
        input.facts ? `Additional facts from the user: ${input.facts}` : "",
        "",
        "Return the completed document in markdown. Keep every statutory citation and every compliance note that appears in the skeleton — they are correct. Do not change any date or figure.",
        "",
        `SKELETON\n${template}`
      ]
        .filter(Boolean)
        .join("\n")
    }
  ];
}

/**
 * Streaming draft. The ~100-second generation now reaches the screen as it happens
 * instead of after a silent wait. Failure at any point degrades to the deterministic
 * template: before the first token the template replaces the output entirely; after
 * tokens have flowed, a clearly-marked note says where the stream broke off.
 */
export async function runDraftStream(input: DraftInput): Promise<DraftStream> {
  const template = buildTemplate(input);
  const meta = { model: aiConfig.chatModel, provider: aiConfig.displayName };

  if (!isAiConfigured()) {
    return {
      ...meta,
      mode: "offline",
      chunks: (async function* () {
        yield offlineTemplateText(template);
      })()
    };
  }

  let stream: Awaited<ReturnType<ReturnType<typeof getClient>["chat"]["completions"]["create"]>>;
  try {
    const client = getClient(AI_TIMEOUT_MS.drafting);
    stream = await client.chat.completions.create({
      model: aiConfig.chatModel,
      temperature: 0.3,
      stream: true,
      messages: buildDraftMessages(input, template)
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "the model call failed";
    return {
      ...meta,
      mode: "offline",
      chunks: (async function* () {
        yield fallbackText(template, reason);
      })()
    };
  }

  return {
    ...meta,
    mode: "live",
    chunks: (async function* () {
      let emittedAnything = false;
      try {
        for await (const part of stream as AsyncIterable<{ choices: { delta?: { content?: string | null } }[] }>) {
          const delta = part.choices[0]?.delta?.content;
          if (delta) {
            emittedAnything = true;
            yield delta;
          }
        }
        if (!emittedAnything) yield fallbackText(template, "the model returned an empty response");
      } catch (error) {
        const reason = error instanceof Error ? error.message : "the stream failed";
        if (emittedAnything) {
          yield `\n\n---\n\n> **The stream broke off here** (${reason}). The deterministic template below is complete and usable as it stands.\n\n${template}`;
        } else {
          yield fallbackText(template, reason);
        }
      }
    })()
  };
}
