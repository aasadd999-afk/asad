import { createContext, useContext } from 'react'
import type { CaseState } from '../../lib/caseState'
import type { CaseBundle, Participant } from '../../lib/types'

export interface CaseCtx {
  bundle: CaseBundle
  state: CaseState
  myId: string
  reload: () => Promise<void>
  nameOf: (uid: string | null | undefined) => string
  participantOf: (uid: string | null | undefined) => Participant | undefined
}

export const CaseContext = createContext<CaseCtx | null>(null)

export function useCase(): CaseCtx {
  const v = useContext(CaseContext)
  if (!v) throw new Error('useCase must be used inside a case page')
  return v
}
