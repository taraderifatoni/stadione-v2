/**
 * W08 cash timing and monthly cash carry. Cash classes stay separate and exact;
 * closing cash may be negative (no implicit funding).
 */

import { addMoney, moneyFromMinor, parseMoney, subtractMoney, type MoneyDTO } from "../w07/money.ts"
import type { ContractEvent } from "../w07/contracts.ts"
import type {
  CostTreatment,
  MonthlyProjectionPeriodDTO,
  ProjectionTotalsDTO,
} from "./types.ts"
import { buildContribution } from "./recognition.ts"

export function zeroMoney(): MoneyDTO {
  return moneyFromMinor("0")
}

export function createEmptyPeriod(
  period: string,
  startDate: string,
  endDateExclusive: string
): MonthlyProjectionPeriodDTO {
  return {
    period,
    startDate,
    endDateExclusive,
    openingCash: zeroMoney(),
    operatingInflow: zeroMoney(),
    investingInflow: zeroMoney(),
    financingInflow: zeroMoney(),
    totalInflow: zeroMoney(),
    operatingOutflow: zeroMoney(),
    investingOutflow: zeroMoney(),
    financingOutflow: zeroMoney(),
    totalOutflow: zeroMoney(),
    closingCash: zeroMoney(),
    recognizedRevenue: zeroMoney(),
    recognizedExpense: zeroMoney(),
    scrNumerator: zeroMoney(),
    scrDenominator: zeroMoney(),
    contributions: [],
  }
}

/** NON_CASH never affects cash. CASH_IN/CASH_OUT affect the effective month by cashClass. */
export function applyCashEvent(
  period: MonthlyProjectionPeriodDTO,
  event: ContractEvent,
  treatment: CostTreatment
): void {
  if (event.flowKind === "NON_CASH") return
  const amount = parseMoney(event.amount)
  if (event.flowKind === "CASH_IN") {
    if (event.cashClass === "OPERATING") {
      period.operatingInflow = addMoney(period.operatingInflow, amount)
    } else if (event.cashClass === "INVESTING") {
      period.investingInflow = addMoney(period.investingInflow, amount)
    } else {
      period.financingInflow = addMoney(period.financingInflow, amount)
    }
    period.contributions.push(
      buildContribution(event, treatment, "CASH_IN", period.period, amount, false)
    )
    return
  }
  if (event.cashClass === "OPERATING") {
    period.operatingOutflow = addMoney(period.operatingOutflow, amount)
  } else if (event.cashClass === "INVESTING") {
    period.investingOutflow = addMoney(period.investingOutflow, amount)
  } else {
    period.financingOutflow = addMoney(period.financingOutflow, amount)
  }
  period.contributions.push(
    buildContribution(event, treatment, "CASH_OUT", period.period, amount, false)
  )
}

/** Carry opening cash month to month; closing = opening + totalInflow - totalOutflow. */
export function finalizeCashCarry(
  periods: readonly MonthlyProjectionPeriodDTO[],
  openingCashInput: MoneyDTO
): void {
  let running = parseMoney(openingCashInput)
  for (const period of periods) {
    period.openingCash = parseMoney(running)
    period.totalInflow = addMoney(
      addMoney(period.operatingInflow, period.investingInflow),
      period.financingInflow
    )
    period.totalOutflow = addMoney(
      addMoney(period.operatingOutflow, period.investingOutflow),
      period.financingOutflow
    )
    period.closingCash = subtractMoney(
      addMoney(period.openingCash, period.totalInflow),
      period.totalOutflow
    )
    running = parseMoney(period.closingCash)
  }
}

export function aggregateTotals(periods: readonly MonthlyProjectionPeriodDTO[]): ProjectionTotalsDTO {
  const totals: ProjectionTotalsDTO = {
    operatingInflow: zeroMoney(),
    investingInflow: zeroMoney(),
    financingInflow: zeroMoney(),
    totalInflow: zeroMoney(),
    operatingOutflow: zeroMoney(),
    investingOutflow: zeroMoney(),
    financingOutflow: zeroMoney(),
    totalOutflow: zeroMoney(),
    closingCash: zeroMoney(),
    recognizedRevenue: zeroMoney(),
    recognizedExpense: zeroMoney(),
    scrNumerator: zeroMoney(),
    scrDenominator: zeroMoney(),
  }
  for (const period of periods) {
    totals.operatingInflow = addMoney(totals.operatingInflow, period.operatingInflow)
    totals.investingInflow = addMoney(totals.investingInflow, period.investingInflow)
    totals.financingInflow = addMoney(totals.financingInflow, period.financingInflow)
    totals.totalInflow = addMoney(totals.totalInflow, period.totalInflow)
    totals.operatingOutflow = addMoney(totals.operatingOutflow, period.operatingOutflow)
    totals.investingOutflow = addMoney(totals.investingOutflow, period.investingOutflow)
    totals.financingOutflow = addMoney(totals.financingOutflow, period.financingOutflow)
    totals.totalOutflow = addMoney(totals.totalOutflow, period.totalOutflow)
    totals.recognizedRevenue = addMoney(totals.recognizedRevenue, period.recognizedRevenue)
    totals.recognizedExpense = addMoney(totals.recognizedExpense, period.recognizedExpense)
    totals.scrNumerator = addMoney(totals.scrNumerator, period.scrNumerator)
    totals.scrDenominator = addMoney(totals.scrDenominator, period.scrDenominator)
  }
  if (periods.length > 0) {
    totals.closingCash = parseMoney(periods[periods.length - 1].closingCash)
  }
  return totals
}
