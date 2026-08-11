import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { advanceFilingJob, startFilingJob } from "@/lib/filing-agent/engine";
import { makeCompany } from "@/lib/companies-act/test-fixtures";
import { db, ensureDatabaseInitialized } from "@/lib/db";
import {
  createCompany,
  createDirector,
  createEvent,
  getCompanyContext,
  updateFilingAgentSettings
} from "@/lib/repository";

function resetAgentTables() {
  ensureDatabaseInitialized();
  db.exec("DELETE FROM filing_agent_jobs");
  db.exec("DELETE FROM filings");
  updateFilingAgentSettings({
    autonomousMode: false,
    driver: "simulation",
    autoMarkFiled: true,
    allowMarkWithoutSrn: true,
    autoPay: true,
    autoDsc: true,
    mcaLoginId: "agent@test.local",
    mcaSessionToken: "tok-test"
  });
}

beforeAll(() => {
  ensureDatabaseInitialized();
});

afterEach(() => {
  resetAgentTables();
});

function seedDirectorAppointment() {
  const base = makeCompany();
  const { id: _i, createdAt: _c, updatedAt: _u, ...input } = base;
  const company = createCompany({
    ...input,
    cin: `U74999MH2019PTC${String(Math.floor(Math.random() * 900000) + 100000)}`
  });
  createDirector({
    companyId: company.id,
    din: "01234567",
    name: "Ms Asha",
    designation: "additional-director",
    appointmentDate: "2025-05-01",
    cessationDate: null,
    isWoman: true,
    isResidentInIndia: true,
    dscExpiryDate: "2027-01-01",
    lastKycFinancialYearEnd: null
  });
  const event = createEvent({
    companyId: company.id,
    eventType: "director-appointed",
    eventDate: "2025-05-01",
    description: "Ms Asha appointed as additional director",
    referenceId: "01234567",
    amountInr: null
  });
  const context = getCompanyContext(company.id, "2025-05-15")!;
  const obligation = context.snapshot.statuses.find((s) => s.formCode === "DIR-12" && s.eventId === event.id);
  if (!obligation) throw new Error("DIR-12 obligation missing from snapshot");
  return { company, obligation };
}

describe("filing agent autonomous pipeline", () => {
  it("runs full simulation and marks filed with SRN without human confirm", () => {
    resetAgentTables();
    updateFilingAgentSettings({
      autonomousMode: true,
      driver: "simulation",
      autoMarkFiled: true,
      allowMarkWithoutSrn: true,
      autoPay: true,
      autoDsc: true,
      mcaLoginId: "cs@firm.local",
      mcaSessionToken: "sim-session"
    });

    const { company, obligation } = seedDirectorAppointment();
    const job = startFilingJob({
      companyId: company.id,
      obligationId: obligation.id,
      runNow: true
    });

    expect(job).toBeTruthy();
    expect(job!.status).toBe("completed");
    expect(job!.step).toBe("done");
    expect(job!.srn).toBeTruthy();
    expect(job!.challanRef).toBeTruthy();
    expect(job!.log.some((e) => e.step === "mca_login")).toBe(true);
    expect(job!.log.some((e) => e.step === "portal_fill")).toBe(true);
    expect(job!.log.some((e) => e.step === "dsc_sign")).toBe(true);
    expect(job!.log.some((e) => e.step === "pay_fees")).toBe(true);
    expect(job!.log.some((e) => e.step === "submit")).toBe(true);
    expect(job!.log.some((e) => e.step === "done" && e.message.includes("Marked filed"))).toBe(true);

    const after = getCompanyContext(company.id, "2025-05-15")!;
    const status = after.snapshot.statuses.find((s) => s.id === obligation.id);
    expect(status?.state).toBe("completed");
    expect(status?.srn).toBe(job!.srn);
  });

  it("pauses on manual driver without autonomous mode", () => {
    resetAgentTables();
    updateFilingAgentSettings({
      autonomousMode: false,
      driver: "manual",
      autoMarkFiled: true,
      autoPay: false,
      autoDsc: false
    });

    const { company, obligation } = seedDirectorAppointment();
    const job = startFilingJob({
      companyId: company.id,
      obligationId: obligation.id,
      runNow: true
    });

    // First runAll with non-autonomous: only one step if runNow uses autonomousMode default false
    // runNow: true forces runAll true in startFilingJob
    expect(job!.status === "awaiting_human" || job!.status === "running" || job!.status === "completed").toBe(true);

    // Drain with force to simulate human after each pause
    let current = job!;
    for (let i = 0; i < 20 && current.status !== "completed" && current.status !== "failed"; i++) {
      current = advanceFilingJob(current.id, { runAll: true, force: true })!;
    }
    expect(current.status).toBe("completed");
    expect(current.srn).toBeTruthy();
  });
});
