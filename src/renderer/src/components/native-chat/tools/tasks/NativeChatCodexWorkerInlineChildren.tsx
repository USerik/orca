import { useContext, useMemo } from 'react'
import {
  openNativeChatWorkerPreview,
  type NativeChatWorkerPreview
} from '../../subagents/native-chat-open-subagent'
import { NativeChatSubagentHead } from '../../subagents/NativeChatSubagentHead'
import { NativeChatSubagentRun } from '../../subagents/NativeChatSubagentRun'
import { nativeChatSubagentHeads } from '../../subagents/native-chat-subagent-scope'
import { NativeChatToolRunWindowContext } from '../runs/native-chat-tool-run-window-context'
import { NativeChatCodexDispatchChildRow } from './NativeChatCodexDispatchChildRow'
import { codexDispatchChildren } from './native-chat-codex-dispatch-children'
import {
  codexWorkerTranscriptRows,
  useCodexWorkerDispatchJournal,
  useCodexWorkerJournalTarget
} from './native-chat-codex-worker-journal'
import { codexWorkerSubagentTranscript } from './native-chat-codex-worker-subagents'
import type { RuntimeClientTarget } from '../../../../../../shared/remote-runtime/host-catalog/runtime-client-target'

export function NativeChatCodexWorkerInlineChildren({
  paneKey,
  preview
}: {
  paneKey: string
  preview: NativeChatWorkerPreview
}): React.JSX.Element | null {
  const target = useCodexWorkerJournalTarget(preview.worker, preview.target)
  const { chatSessionId } = preview.worker
  return target && chatSessionId ? (
    <InlineChildren paneKey={paneKey} preview={preview} target={target} sessionId={chatSessionId} />
  ) : null
}

function InlineChildren({
  paneKey,
  preview,
  target,
  sessionId
}: {
  paneKey: string
  preview: NativeChatWorkerPreview
  target: RuntimeClientTarget
  sessionId: string
}): React.JSX.Element | null {
  const { isVisible } = useContext(NativeChatToolRunWindowContext)
  const { dispatchId } = preview.worker
  const { turnItems } = useCodexWorkerDispatchJournal(
    sessionId,
    target,
    dispatchId,
    isVisible,
    false
  )
  const { conversation, subagentRows, entries } = useMemo(
    () => codexWorkerSubagentTranscript(turnItems, dispatchId),
    [turnItems, dispatchId]
  )
  const dispatches = codexDispatchChildren(turnItems, preview)
  const heads = nativeChatSubagentHeads(conversation, subagentRows, entries, null)
  const rows = codexWorkerTranscriptRows(conversation)
  function open(agentId: string): void {
    openNativeChatWorkerPreview(paneKey, { ...preview, childPath: [agentId] })
  }

  if (
    dispatches.size === 0 &&
    heads.length === 0 &&
    !rows.some(({ groups }) => groups.length > 0)
  ) {
    return null
  }
  return (
    <div className="ml-5 flex flex-col gap-1 border-l border-border/60 pl-2">
      {rows.map(({ id, groups }) => {
        const child = dispatches.get(id)
        return child ? (
          <NativeChatCodexDispatchChildRow
            key={id}
            rowId={id}
            preview={child}
            target={target}
            isVisible={isVisible}
          />
        ) : (
          groups.map((block) => (
            <NativeChatSubagentRun
              key={block.groupId}
              block={block}
              disclosureId={id}
              onOpenSubagent={open}
            />
          ))
        )
      })}
      {heads.map(({ agentId, entry }) => (
        <NativeChatSubagentHead key={agentId} agentId={agentId} entry={entry} onOpen={open} />
      ))}
    </div>
  )
}
