/**
 * Build a filing pack for one obligation. Deterministic mappers only —
 * never invents dates, DINs, or amounts.
 */

import type { FilingPack } from "@/lib/filing-packs/types";
import { mapAdt1 } from "@/lib/filing-packs/mappers/adt-1";
import { mapAoc4 } from "@/lib/filing-packs/mappers/aoc-4";
import { mapChg1 } from "@/lib/filing-packs/mappers/chg-1";
import { mapDir12 } from "@/lib/filing-packs/mappers/dir-12";
import { mapDir3Kyc } from "@/lib/filing-packs/mappers/dir-3-kyc";
import { mapDpt3 } from "@/lib/filing-packs/mappers/dpt-3";
import { mapGeneric } from "@/lib/filing-packs/mappers/generic";
import { mapMgt14 } from "@/lib/filing-packs/mappers/mgt-14";
import { mapMgt7 } from "@/lib/filing-packs/mappers/mgt-7";
import { mapMsme1 } from "@/lib/filing-packs/mappers/msme-1";
import { mapPas3 } from "@/lib/filing-packs/mappers/pas-3";
import type { CompanyContext } from "@/lib/repository";
import type { ObligationStatus } from "@/lib/types";

export function buildFilingPack(context: CompanyContext, obligation: ObligationStatus): FilingPack {
  const code = obligation.formCode?.toUpperCase() ?? "";

  if (code === "DIR-12" || code === "DIR-11") {
    return mapDir12(context, obligation);
  }
  if (code === "MGT-14") {
    return mapMgt14(context, obligation);
  }
  if (code === "CHG-1" || code === "CHG-4" || code === "CHG-9") {
    return mapChg1(context, obligation);
  }
  if (code === "AOC-4" || code === "AOC-4 CFS") {
    return mapAoc4(context, obligation);
  }
  if (code === "MGT-7" || code === "MGT-7A") {
    return mapMgt7(context, obligation);
  }
  if (code === "DIR-3 KYC") {
    return mapDir3Kyc(context, obligation);
  }
  if (code === "ADT-1") {
    return mapAdt1(context, obligation);
  }
  if (code === "PAS-3") {
    return mapPas3(context, obligation);
  }
  if (code === "DPT-3") {
    return mapDpt3(context, obligation);
  }
  if (code === "MSME-1") {
    return mapMsme1(context, obligation);
  }

  return mapGeneric(context, obligation);
}

export function findObligation(context: CompanyContext, obligationId: string): ObligationStatus | null {
  return context.snapshot.statuses.find((s) => s.id === obligationId) ?? null;
}
