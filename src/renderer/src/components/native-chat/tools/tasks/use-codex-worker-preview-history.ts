import { useEffect, useState } from 'react'
import { oldestStructuredAgentSessionCursor } from '../../../../../../shared/agent-session/view/live-read/structured-agent-session-reducer'
import type { useCodexWorkerDispatchJournal } from './native-chat-codex-worker-journal'

/** A task preview can open below the journal tail; keep reading until its turn and roster arrive. */
export function useCodexWorkerPreviewHistory(
  journal: ReturnType<typeof useCodexWorkerDispatchJournal>,
  dispatchId: string,
  isVisible: boolean
) {
  const { state, readCurrent, loadingOlder, olderHistoryGeneration, loadOlder, retainHistory } =
    journal.read
  const [blockedPage, setBlockedPage] = useState<string>()
  const sequence = oldestStructuredAgentSessionCursor(state)?.sequence
  const needsHistory = state.hasOlder && (!journal.turnItemId || journal.missingRoster)
  const page = JSON.stringify([dispatchId, olderHistoryGeneration, sequence])
  const blocked = page === blockedPage

  useEffect(() => (isVisible ? retainHistory() : undefined), [isVisible, retainHistory])
  useEffect(() => {
    if (
      !isVisible ||
      !readCurrent ||
      loadingOlder ||
      !needsHistory ||
      sequence === undefined ||
      blocked
    ) {
      return
    }
    void loadOlder().then((result) => {
      if (result !== 'applied') {
        setBlockedPage(page)
      }
    })
  }, [isVisible, readCurrent, loadingOlder, needsHistory, sequence, blocked, loadOlder, page])

  return {
    loading: needsHistory && sequence !== undefined && !blocked,
    retry: needsHistory && blocked ? () => setBlockedPage(undefined) : undefined
  }
}
