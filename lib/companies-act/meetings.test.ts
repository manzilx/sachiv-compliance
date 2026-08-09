import { describe, expect, it } from "vitest";

import { CRORE } from "@/lib/companies-act/classification";
import {
  agmWindow,
  assessAgm,
  assessBoardMeetings,
  assessMeetingNotice,
  assessMinutes,
  assessQuorum,
  boardQuorum,
  generalMeetingQuorum,
  nextBoardMeetingWindow
} from "@/lib/companies-act/meetings";
import { makeCompany, makeMeeting } from "@/lib/companies-act/test-fixtures";

describe("s.174 board quorum", () => {
  it("is two directors for a small board", () => {
    expect(boardQuorum(2)).toBe(2);
    expect(boardQuorum(3)).toBe(2);
    expect(boardQuorum(6)).toBe(2);
  });

  it("is one-third once one-third exceeds two, rounding a fraction up", () => {
    expect(boardQuorum(7)).toBe(3);
    expect(boardQuorum(9)).toBe(3);
    expect(boardQuorum(10)).toBe(4);
  });
});

describe("s.103 general meeting quorum", () => {
  it("is two members for a private company", () => {
    expect(generalMeetingQuorum(makeCompany(), 5000)).toBe(2);
  });

  it("steps 5 / 15 / 30 for a public company by member count", () => {
    const pub = makeCompany({ companyClass: "public" });
    expect(generalMeetingQuorum(pub, 1000)).toBe(5);
    expect(generalMeetingQuorum(pub, 1001)).toBe(15);
    expect(generalMeetingQuorum(pub, 5000)).toBe(15);
    expect(generalMeetingQuorum(pub, 5001)).toBe(30);
  });
});

describe("s.96 AGM window", () => {
  const company = makeCompany();

  it("gives a first AGM nine months from the first year end and no extension", () => {
    const w = agmWindow({ company, financialYearEnd: "2025-03-31", isFirstAgm: true, previousAgmDate: null });
    expect(w.dueDate).toBe("2025-12-31");
    expect(w.extensionAvailable).toBe(false);
  });

  it("gives a later AGM six months from the year end", () => {
    const w = agmWindow({ company, financialYearEnd: "2025-03-31", isFirstAgm: false, previousAgmDate: "2024-09-30" });
    expect(w.dueDate).toBe("2025-09-30");
  });

  it("lets the fifteen-month ceiling bind when the previous AGM was early", () => {
    // Previous AGM 20 June 2024 → fifteen months lands on 20 September 2025, before the six-month date.
    const w = agmWindow({ company, financialYearEnd: "2025-03-31", isFirstAgm: false, previousAgmDate: "2024-06-20" });
    expect(w.dueDate).toBe("2025-09-20");
    expect(w.basis).toContain("fifteen-month ceiling");
  });

  it("derives the latest notice date giving 21 clear days", () => {
    const w = agmWindow({ company, financialYearEnd: "2025-03-31", isFirstAgm: false, previousAgmDate: "2024-09-30" });
    expect(w.latestNoticeDate).toBe("2025-09-08");
  });
});

describe("s.173 board meetings", () => {
  const bigCompany = makeCompany({ turnoverInr: 200 * CRORE, incorporationDate: "2015-01-01" });

  const quarterly = ["2025-02-10", "2025-05-20", "2025-08-25", "2025-11-20"].map((d, i) =>
    makeMeeting({ id: `m${i}`, meetingDate: d })
  );

  it("passes a company with four meetings and no gap over 120 days", () => {
    const findings = assessBoardMeetings({
      company: bigCompany,
      meetings: quarterly,
      calendarYear: 2025,
      asOf: "2025-12-31"
    });
    expect(findings.some((f) => f.severity === "critical" || f.severity === "high")).toBe(false);
  });

  it("flags a closed year with only three meetings as a completed default", () => {
    const findings = assessBoardMeetings({
      company: bigCompany,
      meetings: quarterly.slice(0, 3),
      calendarYear: 2025,
      asOf: "2026-02-01"
    });
    const count = findings.find((f) => f.key === "board-meeting-count");
    expect(count?.severity).toBe("critical");
    expect(count?.citations.some((c) => c.provision === "s.172")).toBe(true);
  });

  it("flags a gap over 120 days between consecutive meetings", () => {
    const spread = [makeMeeting({ id: "a", meetingDate: "2025-01-10" }), makeMeeting({ id: "b", meetingDate: "2025-06-30" })];
    const findings = assessBoardMeetings({ company: bigCompany, meetings: spread, calendarYear: 2025, asOf: "2025-12-31" });
    expect(findings.some((f) => f.title.includes("120 days"))).toBe(true);
  });

  it("applies the s.173(5) half-year test to a small company instead", () => {
    const small = makeCompany({ incorporationDate: "2015-01-01" });
    const two = [makeMeeting({ id: "a", meetingDate: "2025-03-10" }), makeMeeting({ id: "b", meetingDate: "2025-09-20" })];
    const findings = assessBoardMeetings({ company: small, meetings: two, calendarYear: 2025, asOf: "2025-12-31" });
    expect(findings.some((f) => f.key === "board-meeting-halves" && f.severity === "low")).toBe(true);
  });

  it("flags a short gap between the two half-yearly meetings", () => {
    const small = makeCompany({ incorporationDate: "2015-01-01" });
    const tooClose = [makeMeeting({ id: "a", meetingDate: "2025-06-20" }), makeMeeting({ id: "b", meetingDate: "2025-07-10" })];
    const findings = assessBoardMeetings({ company: small, meetings: tooClose, calendarYear: 2025, asOf: "2025-12-31" });
    expect(findings.some((f) => f.key === "board-meeting-gap-min")).toBe(true);
  });

  it("requires the first board meeting within thirty days of incorporation", () => {
    const fresh = makeCompany({ incorporationDate: "2025-01-10" });
    const late = [makeMeeting({ id: "a", meetingDate: "2025-03-01" })];
    const findings = assessBoardMeetings({ company: fresh, meetings: late, calendarYear: 2025, asOf: "2025-12-31" });
    expect(findings.some((f) => f.key === "first-board-meeting" && f.title.includes("late"))).toBe(true);
  });

  it("plans the next meeting inside the 120-day ceiling", () => {
    const w = nextBoardMeetingWindow({ company: bigCompany, lastBoardMeetingDate: "2025-08-25", asOf: "2025-10-01" });
    expect(w.latestDate).toBe("2025-12-23");
    expect(w.latestNoticeDate).toBe("2025-12-15");
  });
});

describe("notice, quorum and minutes", () => {
  const company = makeCompany();

  it("accepts 21 clear days for a general meeting", () => {
    const agm = makeMeeting({ meetingType: "agm", noticeDate: "2025-09-08", meetingDate: "2025-09-30", attendeeCount: 3 });
    expect(assessMeetingNotice(company, agm)[0].severity).toBe("low");
  });

  it("rejects short notice for a general meeting without 95% consent", () => {
    const agm = makeMeeting({ meetingType: "agm", noticeDate: "2025-09-20", meetingDate: "2025-09-30" });
    expect(assessMeetingNotice(company, agm)[0].severity).toBe("critical");
  });

  it("accepts short notice where 95% of members consented", () => {
    const agm = makeMeeting({
      meetingType: "agm",
      noticeDate: "2025-09-20",
      meetingDate: "2025-09-30",
      shorterNoticeConsentCount: 4
    });
    expect(assessMeetingNotice(company, agm)[0].severity).toBe("low");
  });

  it("treats short board notice as valid where an independent director attended", () => {
    const board = makeMeeting({ noticeDate: "2025-04-08", meetingDate: "2025-04-10", independentDirectorsPresent: 1 });
    expect(assessMeetingNotice(company, board)[0].severity).toBe("low");
  });

  it("requires ratification for short board notice with no independent director", () => {
    const board = makeMeeting({ noticeDate: "2025-04-08", meetingDate: "2025-04-10" });
    const f = assessMeetingNotice(company, board)[0];
    expect(f.severity).toBe("high");
    expect(f.detail).toContain("ratification");
  });

  it("fails a board meeting held without quorum", () => {
    const board = makeMeeting({ attendeeCount: 1, boardStrengthOnDate: 3 });
    expect(assessQuorum(company, board)[0].severity).toBe("critical");
  });

  it("fails a general meeting held without quorum and cites s.103(2)", () => {
    const agm = makeMeeting({ meetingType: "agm", attendeeCount: 1 });
    expect(assessQuorum(company, agm)[0].detail).toContain("s.103(2)");
  });

  it("flags minutes not entered within thirty days", () => {
    const board = makeMeeting({ meetingDate: "2025-04-10", minutesEnteredDate: null });
    expect(assessMinutes(board, "2025-06-01")[0].severity).toBe("high");
  });

  it("accepts minutes entered on the thirtieth day", () => {
    const board = makeMeeting({ meetingDate: "2025-04-10", minutesEnteredDate: "2025-05-10" });
    expect(assessMinutes(board, "2025-06-01")[0].severity).toBe("low");
  });
});

describe("assessAgm", () => {
  const company = makeCompany();
  const window = agmWindow({ company, financialYearEnd: "2025-03-31", isFirstAgm: false, previousAgmDate: "2024-09-30" });

  it("raises a critical finding when the AGM was never held and the window has closed", () => {
    const findings = assessAgm({ company, window, agm: null, asOf: "2025-11-15" });
    expect(findings[0].severity).toBe("critical");
    expect(findings[0].citations.some((c) => c.provision === "s.99")).toBe(true);
  });

  it("tells the CS the notice deadline while the window is still open", () => {
    const findings = assessAgm({ company, window, agm: null, asOf: "2025-08-01" });
    expect(findings[0].severity).toBe("medium");
    expect(findings[0].detail).toContain("2025-09-08");
  });

  it("exempts an OPC entirely", () => {
    const opc = makeCompany({ companyClass: "opc" });
    const findings = assessAgm({ company: opc, window, agm: null, asOf: "2025-11-15" });
    expect(findings[0].key).toBe("agm-not-required");
  });
});
