import { todayIso } from "@/lib/companies-act/dates";
import { ok, notFound, serverError } from "@/lib/api-utils";
import {
  attachDocument,
  createEvent,
  createMeeting,
  getCompanyContext,
  getDocument,
  markDocumentApplied,
  recordObligationOutcome
} from "@/lib/repository";

export const dynamic = "force-dynamic";

const unprocessable = (error: string) => Response.json({ error }, { status: 422 });

/**
 * Apply the classifier's proposal — the one place a document is allowed to change the
 * record, and only on an explicit user click. Fields the model was not certain of are
 * null; where a null field is REQUIRED to act (an event with no date), the apply refuses
 * with an explanation instead of guessing, because guessing is exactly what this layer
 * exists to prevent.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const document = getDocument(id);
    if (!document) return notFound("No document with that id.");
    if (document.status === "applied") return unprocessable("This proposal has already been applied.");

    const proposal = document.classification?.proposal;
    if (!proposal || proposal.kind === "none") return unprocessable("This document carries no proposed action.");

    if (proposal.kind === "mark-filing-filed") {
      const filing = recordObligationOutcome({
        companyId: document.companyId,
        obligationId: proposal.obligationId,
        status: "filed",
        // The acknowledgement's own date where stated; today only as the recording date fallback.
        filedDate: proposal.filedDate ?? todayIso(),
        srn: proposal.srn,
        notes: `Recorded from ${document.originalName}.`
      });
      if (!filing) return unprocessable("The obligation this proposal targets is no longer in the calendar.");
      attachDocument(document.id, { obligationId: proposal.obligationId });
    }

    if (proposal.kind === "record-event") {
      if (!proposal.eventDate) {
        return unprocessable("The document does not state the event date, so the event cannot be recorded from it. Record it manually with the correct date.");
      }
      const event = createEvent({
        companyId: document.companyId,
        eventType: proposal.eventType,
        eventDate: proposal.eventDate,
        description: proposal.description || `Recorded from ${document.originalName}.`,
        referenceId: null,
        amountInr: proposal.amountInr
      });
      attachDocument(document.id, { eventId: event.id });
    }

    if (proposal.kind === "record-meeting") {
      if (!proposal.meetingDate) {
        return unprocessable("The document does not state the meeting date, so the meeting cannot be recorded from it. Record it manually with the correct date.");
      }
      createMeeting({
        companyId: document.companyId,
        meetingType: proposal.meetingType,
        meetingDate: proposal.meetingDate,
        noticeDate: null,
        attendeeCount: proposal.attendeeCount ?? 0,
        boardStrengthOnDate: null,
        independentDirectorsPresent: 0,
        shorterNoticeConsentCount: null,
        isAdjourned: false,
        minutesEnteredDate: null,
        agenda: `Recorded from ${document.originalName}.`,
        notes: ""
      });
    }

    markDocumentApplied(document.id);
    return ok({ context: getCompanyContext(document.companyId) });
  } catch (error) {
    return serverError(error);
  }
}
