import { ok, parseBody, serverError } from "@/lib/api-utils";
import {
  createCompany,
  createDirector,
  createKmp,
  createMeeting,
  getCompanyContext,
  upsertFiling,
  upsertRegister
} from "@/lib/repository";
import { onboardInputSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/**
 * One-shot onboarding: the company, its people, its meeting history and its registers,
 * then the pre-engagement history is closed at the cutoff so only the live workload
 * remains — the same mechanism the seed uses. Without that closing step, years of
 * historic defaults would drown every new company at a health score of zero.
 */
export async function POST(request: Request) {
  const parsed = await parseBody(request, onboardInputSchema);
  if ("response" in parsed) return parsed.response;
  const input = parsed.data;

  try {
    const company = createCompany(input.company);

    for (const director of input.directors) {
      createDirector({ ...director, companyId: company.id, cessationDate: null });
    }
    for (const kmp of input.kmp) {
      createKmp({ ...kmp, companyId: company.id, cessationDate: null });
    }

    if (input.lastAgmDate) {
      createMeeting({
        companyId: company.id,
        meetingType: "agm",
        meetingDate: input.lastAgmDate,
        noticeDate: null,
        attendeeCount: 0,
        boardStrengthOnDate: null,
        independentDirectorsPresent: 0,
        shorterNoticeConsentCount: null,
        isAdjourned: false,
        minutesEnteredDate: input.lastAgmDate,
        agenda: "Annual general meeting (recorded at onboarding)",
        notes: "Recorded from the predecessor's file during onboarding."
      });
    }
    for (const meetingDate of input.boardMeetingDates) {
      createMeeting({
        companyId: company.id,
        meetingType: "board",
        meetingDate,
        noticeDate: null,
        attendeeCount: 0,
        boardStrengthOnDate: null,
        independentDirectorsPresent: 0,
        shorterNoticeConsentCount: null,
        isAdjourned: false,
        minutesEnteredDate: meetingDate,
        agenda: "Board meeting (recorded at onboarding)",
        notes: "Recorded from the predecessor's file during onboarding."
      });
    }

    for (const register of input.registers) {
      upsertRegister({
        companyId: company.id,
        registerCode: register.registerCode,
        isMaintained: register.isMaintained,
        lastUpdatedDate: register.isMaintained ? input.onboardedOn : null,
        keptAt: "Registered office",
        notes: ""
      });
    }

    /* Close the pre-onboarding history: everything due before the cutoff was either done
       by the previous adviser or dealt with on takeover. Marked filed ON the due date so
       no additional fee or penalty is carried forward. */
    const context = getCompanyContext(company.id);
    let closed = 0;
    if (context) {
      for (const obligation of context.snapshot.statuses) {
        if (obligation.state !== "overdue") continue;
        if (obligation.dueDate >= input.onboardedOn) continue;
        upsertFiling({
          companyId: company.id,
          obligationId: obligation.id,
          formCode: obligation.formCode ?? "",
          financialYearEnd: obligation.financialYearEnd,
          eventId: obligation.eventId,
          dueDate: obligation.dueDate,
          filedDate: obligation.dueDate,
          srn: obligation.formCode ? `LEGACY-${obligation.formCode.replace(/[^A-Z0-9]/g, "")}` : null,
          status: "filed",
          normalFeeInr: obligation.normalFeeInr,
          notes: `Closed on onboarding (${input.onboardedOn}) — evidence held in the predecessor's file.`
        });
        closed += 1;
      }
    }

    return ok({ companyId: company.id, closedHistoricObligations: closed });
  } catch (error) {
    return serverError(error);
  }
}
