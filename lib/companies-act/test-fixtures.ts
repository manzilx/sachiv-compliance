import { CRORE } from "@/lib/companies-act/classification";
import type { Company, Meeting, StatutoryEvent } from "@/lib/types";

/** A plain private company with small-company numbers. Override any field per test. */
export function makeCompany(overrides: Partial<Company> = {}): Company {
  return {
    id: "co-1",
    cin: "U74999MH2019PTC123456",
    name: "Fixture Co Private Limited",
    companyClass: "private",
    category: "company-limited-by-shares",
    listingStatus: "unlisted",
    isSection8: false,
    isNidhi: false,
    isGovernmentCompany: false,
    isHoldingCompany: false,
    isSubsidiaryCompany: false,
    incorporationDate: "2019-04-15",
    financialYearEnd: "03-31",
    registeredOfficeState: "Maharashtra",
    registeredOfficeCity: "Mumbai",
    paidUpCapitalInr: 1 * CRORE,
    turnoverInr: 12 * CRORE,
    netWorthInr: 8 * CRORE,
    netProfitInr: 1 * CRORE,
    outstandingLoansDebenturesDepositsInr: 0,
    bankBorrowingsInr: 0,
    outstandingDepositsInr: 0,
    numberOfMembers: 4,
    acceptsPublicDeposits: false,
    costRecordsSector: "none",
    hasMsmeDuesBeyond45Days: false,
    createdAt: "2019-04-15T00:00:00.000Z",
    updatedAt: "2019-04-15T00:00:00.000Z",
    ...overrides
  };
}

export function makeMeeting(overrides: Partial<Meeting> = {}): Meeting {
  return {
    id: "mtg-1",
    companyId: "co-1",
    meetingType: "board",
    meetingDate: "2025-04-10",
    noticeDate: "2025-04-01",
    attendeeCount: 3,
    boardStrengthOnDate: 3,
    independentDirectorsPresent: 0,
    shorterNoticeConsentCount: null,
    isAdjourned: false,
    minutesEnteredDate: "2025-04-20",
    agenda: "Routine business",
    notes: "",
    ...overrides
  };
}

export function makeEvent(overrides: Partial<StatutoryEvent> = {}): StatutoryEvent {
  return {
    id: "evt-1",
    companyId: "co-1",
    eventType: "director-appointed",
    eventDate: "2025-05-01",
    description: "Ms A appointed as an additional director",
    referenceId: null,
    amountInr: null,
    createdAt: "2025-05-01T00:00:00.000Z",
    ...overrides
  };
}
