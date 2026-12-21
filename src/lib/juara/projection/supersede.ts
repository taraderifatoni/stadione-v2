/**
 * W08 supersedes policy v1: any event carrying `supersedes` is rejected explicitly
 * with SUPERSEDES_UNSUPPORTED until chain semantics are approved.
 */

import type { ContractEvent } from "../w07/contracts.ts"
import { issue, type ProjectionIssue } from "./errors.ts"

export function rejectSupersedes(events: readonly ContractEvent[]): ProjectionIssue[] {
  const issues: ProjectionIssue[] = []
  events.forEach((event, index) => {
    if (event.supersedes !== undefined) {
      issues.push(
        issue(
          "SUPERSEDES_UNSUPPORTED",
          `events[${index}].supersedes`,
          `Event ${event.eventId} carries supersedes=${event.supersedes}; v1 rejects supersedes chains.`
        )
      )
    }
  })
  return issues
}
