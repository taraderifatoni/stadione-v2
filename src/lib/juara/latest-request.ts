/** Guards against an older async detail response overwriting the currently selected playbook. */
export interface RequestToken {
  id: number
  isCurrent: () => boolean
}

export function createLatestGuard() {
  let latest = 0
  return {
    next(): RequestToken {
      const id = ++latest
      return { id, isCurrent: () => id === latest }
    },
  }
}
