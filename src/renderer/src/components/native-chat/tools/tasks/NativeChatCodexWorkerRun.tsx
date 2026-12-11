import { useContext } from 'react'
import { openOrchestrationDispatch } from '@/lib/agent-session/open/open-agent-message-sender'
import type { RuntimeClientTarget } from '../../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { NativeChatCodexWorkerStart } from '../../conversation/slots/native-chat-codex-worker-slots'
import { NativeChatSubagentRun } from '../../subagents/NativeChatSubagentRun'
import { NativeChatSubagentSheetHost } from '../../subagents/NativeChatSubagentSheetLayer'
import { openNativeChatWorkerPreview } from '../../subagents/native-chat-open-subagent'
import { NativeChatVisualOwnerContext } from '../../media/visuals/native-chat-visual-owner'
import { NativeChatCodexWorkerInlineChildren } from './NativeChatCodexWorkerInlineChildren'
import { NativeChatMarkdown } from '../../markdown/NativeChatMarkdown'
import { NativeChatCodeBlock } from '../../markdown/code/NativeChatCodeBlock'
import { describeLatestToolCall } from '../../../../../../shared/native-chat/tools/native-chat-tool-activity'
import {
  codexWorkerSubagentEntry,
  useCodexWorkerDispatchJournal,
  useCodexWorkerJournalTarget
} from './native-chat-codex-worker-journal'

function WorkerDetail({
  start: { worker },
  target
}: {
  start: NativeChatCodexWorkerStart
  target: RuntimeClientTarget
}): React.JSX.Element | null {
  const host = useCodexWorkerJournalTarget(worker, target)
  return host && worker.chatSessionId ? (
    <WorkerJournalDetail worker={worker} sessionId={worker.chatSessionId} target={host} />
  ) : (
    <WorkerDetailText text={codexWorkerSubagentEntry(worker).lastMessage ?? ''} />
  )
}

function WorkerJournalDetail({
  worker,
  sessionId,
  target
}: {
  worker: NativeChatCodexWorkerStart['worker']
  sessionId: string
  target: RuntimeClientTarget
}): React.JSX.Element {
  const { rows, working } = useCodexWorkerDispatchJournal(
    sessionId,
    target,
    worker.dispatchId,
    true
  )
  const call = working
    ? rows
        .findLast((row) =>
          row.tools.some((tool) => tool.type === 'tool-call' && tool.state === 'running')
        )
        ?.tools.findLast((tool) => tool.type === 'tool-call' && tool.state === 'running')
    : undefined
  const operation = call?.type === 'tool-call' ? describeLatestToolCall(call) : ''
  const text =
    operation ||
    rows.findLast((row) => row.text)?.text ||
    codexWorkerSubagentEntry(worker).lastMessage ||
    ''
  return <WorkerDetailText text={text} />
}

function WorkerDetailText({ text }: { text: string }): React.JSX.Element {
  return (
    <NativeChatMarkdown
      content={text}
      variant="document"
      renderCodeBlock={NativeChatCodeBlock}
      className="text-sm"
    />
  )
}

export function NativeChatCodexWorkerRun({
  groupId,
  starts,
  target: suppliedTarget
}: {
  groupId: string
  starts: readonly NativeChatCodexWorkerStart[]
  target?: RuntimeClientTarget
}): React.JSX.Element | null {
  const host = useContext(NativeChatSubagentSheetHost)
  const owner = useContext(NativeChatVisualOwnerContext)
  const target = owner?.target ?? suppliedTarget
  return (
    <NativeChatSubagentRun
      disclosureId={groupId}
      block={{
        type: 'subagent-group',
        groupId,
        agents: starts.map(({ worker }) => codexWorkerSubagentEntry(worker))
      }}
      renderDetails={(id) => {
        const start = starts.find(({ worker }) => worker.dispatchId === id)
        if (start?.report) {
          return <WorkerDetailText text={start.report.text} />
        }
        return start && target ? <WorkerDetail start={start} target={target} /> : undefined
      }}
      renderChildren={(id) => {
        const start = starts.find(({ worker }) => worker.dispatchId === id)
        return host && target && start ? (
          <NativeChatCodexWorkerInlineChildren
            paneKey={host.paneKey}
            preview={{ ...start, target }}
          />
        ) : null
      }}
      onOpenSubagent={
        target
          ? (id) => {
              const start = starts.find(({ worker }) => worker.dispatchId === id)
              if (!start) {
                return
              }
              if (host) {
                openNativeChatWorkerPreview(host.paneKey, { ...start, target })
              } else {
                void openOrchestrationDispatch(`dispatch:${id}`, start.worker.title, target)
              }
            }
          : undefined
      }
    />
  )
}
