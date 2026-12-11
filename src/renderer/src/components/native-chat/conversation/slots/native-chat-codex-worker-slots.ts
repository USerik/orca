import type { NativeChatMessage } from '../../../../../../shared/native-chat/native-chat-types'
import type { OrchestrationSessionWorker } from '../../../../../../shared/orchestration-session-workers'
import type { NativeChatTranscriptSlot } from './native-chat-transcript-slots'

export type NativeChatCodexWorkerStart = {
  message: NativeChatMessage
  worker: OrchestrationSessionWorker
}

/** Group adjacent launch receipts without hiding mail, approvals or other transcript rows. */
export function nativeChatCodexWorkerSlots(
  slots: NativeChatTranscriptSlot[],
  workers: readonly OrchestrationSessionWorker[]
): NativeChatTranscriptSlot[] {
  const byDispatch = new Map(
    workers
      .filter((worker) => worker.agent === 'codex' && worker.chatSessionId !== null)
      .map((worker) => [worker.dispatchId, worker])
  )
  if (byDispatch.size === 0) {
    return slots
  }
  const result: NativeChatTranscriptSlot[] = []
  for (const slot of slots) {
    const worker =
      slot.kind === 'message' && slot.message.agentStartDispatchId
        ? byDispatch.get(slot.message.agentStartDispatchId)
        : undefined
    if (
      !worker ||
      slot.kind !== 'message' ||
      !slot.drawsMessage ||
      slot.status ||
      slot.receipt ||
      slot.turnDiff ||
      slot.openedPullRequests ||
      slot.leaving ||
      slot.message.agentStartItems?.length ||
      slot.message.mergedEvents?.length
    ) {
      result.push(slot)
      continue
    }
    const start = { message: slot.message, worker }
    const previous = result.at(-1)
    if (
      previous?.kind === 'message' &&
      previous.codexWorkerStarts &&
      previous.turnKey === slot.turnKey
    ) {
      previous.codexWorkerStarts.push(start)
    } else {
      result.push({ ...slot, codexWorkerStarts: [start] })
    }
  }
  return result
}
