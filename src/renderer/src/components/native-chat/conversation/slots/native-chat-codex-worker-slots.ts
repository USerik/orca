import type { NativeChatMessage } from '../../../../../../shared/native-chat/native-chat-types'
import type { OrchestrationSessionWorker } from '../../../../../../shared/orchestration-session-workers'
import { agentMessageTranscriptText } from '../../../../../../shared/agent-session/view/messages/agent-message-display-text'
import type { NativeChatTranscriptSlotsInput } from './native-chat-transcript-input'
import type {
  NativeChatMessageSlot,
  NativeChatTranscriptSlot
} from './native-chat-transcript-slots'
import { nativeChatMessageSlotHeight } from './native-chat-message-slot-height'
import { NATIVE_CHAT_ONE_LINE_ROW_PX } from '../../viewport/virtualization/native-chat-row-height-estimate'

export type NativeChatCodexWorkerStart = {
  worker: OrchestrationSessionWorker
  prompt: string
  receipt?: NativeChatMessage
}

type Placement = { index: number; turnKey: string | undefined }

function placementAtTime(
  slots: readonly NativeChatTranscriptSlot[],
  startedAt: number
): Placement | undefined {
  let last: Placement | undefined
  for (const [index, slot] of slots.entries()) {
    if (slot.kind !== 'message' || slot.message.timestamp === null) {
      continue
    }
    if (slot.message.timestamp > startedAt) {
      // This dispatch predates the loaded history.
      return last && { index, turnKey: last.turnKey ?? slot.turnKey }
    }
    last = { index: index + 1, turnKey: slot.turnKey ?? last?.turnKey }
  }
  return last
}

function rowForGroup(
  groupId: string,
  turnKey: string | undefined,
  starts: NativeChatCodexWorkerStart[],
  typography: NativeChatTranscriptSlotsInput['typography']
): NativeChatMessageSlot {
  const message: NativeChatMessage = {
    id: groupId,
    role: 'system',
    source: 'transcript',
    timestamp: starts[0]!.worker.startedAt,
    blocks: []
  }
  return {
    kind: 'message',
    message,
    turnKey,
    activeTurnIsWorking: false,
    trailingRun: false,
    receipt: undefined,
    status: undefined,
    folded: false,
    drawsMessage: true,
    turnFolds: false,
    turnDiff: undefined,
    codexWorkerStarts: starts,
    estimatedHeight: NATIVE_CHAT_ONE_LINE_ROW_PX * (typography?.spacingScale ?? 1)
  }
}

/** The dispatch roster includes adopted conversations and follow-ups even without a creation row. */
export function nativeChatCodexWorkerSlots(
  slots: NativeChatTranscriptSlot[],
  {
    messages,
    workers = [],
    typography
  }: Pick<NativeChatTranscriptSlotsInput, 'messages' | 'workers' | 'typography'>
): NativeChatTranscriptSlot[] {
  const explicit = new Map<string, NativeChatMessage>()
  const handoffs = new Map<string, NativeChatMessage>()
  for (const row of messages) {
    if (row.agentStartDispatchId) {
      explicit.set(row.agentStartDispatchId, row)
    } else if (row.agentHandoff) {
      const sender = row.from?.senders[0]
      const chat = sender?.party.orcaSessionId
      if (sender?.agent === 'codex' && chat) {
        handoffs.set(chat, row)
      }
    }
  }
  const codex = workers
    .filter(
      (worker) =>
        worker.chatSessionId &&
        (worker.agent === 'codex' ||
          (!worker.agent &&
            (handoffs.has(worker.chatSessionId) ||
              explicit.get(worker.dispatchId)?.from?.senders[0]?.agent === 'codex')))
    )
    .toSorted((a, b) => a.startedAt - b.startedAt)
  if (codex.length === 0) {
    return slots
  }
  const placementById = new Map<string, Placement>()
  let turnKey: string | undefined
  for (const [index, slot] of slots.entries()) {
    if (slot.kind === 'message') {
      turnKey = slot.turnKey ?? turnKey
      placementById.set(slot.message.id, { index, turnKey })
    }
  }
  const groups = new Map<string, { placement: Placement; starts: NativeChatCodexWorkerStart[] }>()
  const replaced = new Set<string>()
  for (const worker of codex) {
    const start = explicit.get(worker.dispatchId)
    const timed = placementAtTime(slots, worker.startedAt)
    const handoff = handoffs.get(worker.chatSessionId!)
    const handoffPlacement = handoff && placementById.get(handoff.id)
    // Launch facts can be thread-scoped, and Dispatch start times can have second precision.
    const matchesHandoff =
      handoff &&
      !replaced.has(handoff.id) &&
      handoffPlacement &&
      ((handoffPlacement.turnKey !== undefined && handoffPlacement.turnKey === timed?.turnKey) ||
        (handoff.timestamp !== null && Math.abs(handoff.timestamp - worker.startedAt) < 1_000))
    const receipt = start ?? (matchesHandoff ? handoff : undefined)
    const receiptPlacement = receipt && placementById.get(receipt.id)
    const placement = receiptPlacement ?? timed
    if (!placement) {
      continue
    }
    const found = receipt && receiptPlacement && !receipt.mergedEvents?.length ? receipt : undefined
    if (found) {
      replaced.add(found.id)
    }
    const groupId = `codex-workers:${placement.turnKey ?? worker.dispatchId}`
    const prompt = start ? agentMessageTranscriptText(start.blocks, start.from) : ''
    const group = groups.get(groupId)
    if (group) {
      group.starts.push({ worker, prompt, receipt: found })
    } else {
      groups.set(groupId, { placement, starts: [{ worker, prompt, receipt: found }] })
    }
  }
  if (groups.size === 0) {
    return slots
  }
  const insertions = new Map<number, NativeChatMessageSlot[]>()
  for (const [id, { placement, starts }] of groups) {
    const at = insertions.get(placement.index) ?? []
    at.push(rowForGroup(id, placement.turnKey, starts, typography))
    insertions.set(placement.index, at)
  }
  const result: NativeChatTranscriptSlot[] = []
  for (const [index, slot] of slots.entries()) {
    result.push(...(insertions.get(index) ?? []))
    if (slot.kind !== 'message' || !replaced.has(slot.message.id)) {
      result.push(slot)
    } else if (slot.status || slot.receipt || slot.turnDiff || slot.openedPullRequests) {
      const rest = { ...slot, drawsMessage: false, folded: true }
      result.push({
        ...rest,
        estimatedHeight: nativeChatMessageSlotHeight(rest.message, rest, typography)
      })
    }
  }
  result.push(...(insertions.get(slots.length) ?? []))
  return result
}
