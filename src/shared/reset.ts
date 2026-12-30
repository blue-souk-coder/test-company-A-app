/** Starting again on one computer: what would go, in the words the person reads. */
export type ResetView = {
  /** What goes, with how many there are. Only what is really there. */ goes: string[]
  /** What cannot be had again afterwards, whatever is saved first. */ lost: string[]
  /** The Knowledge Base on this computer. It stays unless they choose otherwise, and `why` says when it has to. */ copy: { path: string; why: string } | null
  /** Shared things would have to be let in again by an administrator. */ shares: boolean
  /** Something is being written or saved, so not now. */ busy: string
}
export const RESET_WORD = 'RESET'
