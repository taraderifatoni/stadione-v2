/** Revision guard: an edit invalidates every in-flight preview response. */
export interface PreviewToken {
  id: number
  isCurrent: () => boolean
}

export function createRevisionGuard() {
  let revision = 0
  return {
    next(): PreviewToken {
      const id = ++revision
      return { id, isCurrent: () => id === revision }
    },
    invalidate() {
      revision++
      return revision
    },
  }
}
