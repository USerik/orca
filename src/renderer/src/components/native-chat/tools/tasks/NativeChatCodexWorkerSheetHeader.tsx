import { useContext, useMemo } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { openOrchestrationDispatch } from '@/lib/agent-session/open/open-agent-message-sender'
import { NativeChatEventOpenButton } from '../../messages/events/NativeChatEventOpenButton'
import { useNativeChatWorkers } from '../../native-chat-workers-context'
import {
  openNativeChatWorkerPreview,
  type NativeChatWorkerPreview
} from '../../subagents/native-chat-open-subagent'
import { NativeChatSubagentSheetHeader } from '../../subagents/NativeChatSubagentSheetHeader'
import { NativeChatSubagentSheetHost } from '../../subagents/NativeChatSubagentSheetLayer'
import { codexWorkerSubagentEntry } from './native-chat-codex-worker-journal'
import {
  codexWorkerChildPath,
  type codexWorkerSubagentTranscript
} from './native-chat-codex-worker-subagents'

const NO_SUBAGENT_ROWS = new Map()

export function NativeChatCodexWorkerSheetHeader({
  preview,
  titleId,
  onClose,
  stop,
  transcript
}: {
  preview: NativeChatWorkerPreview
  titleId: string
  onClose: () => void
  stop?: React.ReactNode
  transcript?: ReturnType<typeof codexWorkerSubagentTranscript>
}): React.JSX.Element {
  const t = useTranslate()
  const host = useContext(NativeChatSubagentSheetHost)
  const workers = useNativeChatWorkers()
  const { worker } = preview
  const entries = useMemo(() => {
    const byId = new Map([[worker.dispatchId, codexWorkerSubagentEntry(worker)]])
    for (const entry of workers) {
      if (
        entry.agent === 'codex' ||
        (!entry.agent && entry.chatSessionId === worker.chatSessionId)
      ) {
        byId.set(entry.dispatchId, codexWorkerSubagentEntry(entry))
      }
    }
    for (const [id, entry] of transcript?.entries ?? []) {
      byId.set(id, entry)
    }
    return byId
  }, [worker, workers, transcript])
  function select(id: string | null): void {
    if (id === null) {
      onClose()
      return
    }
    if (host && (id === worker.dispatchId || transcript?.parents.has(id))) {
      const childPath = transcript
        ? codexWorkerChildPath(id, worker.dispatchId, transcript.parents)
        : []
      openNativeChatWorkerPreview(host.paneKey, { ...preview, childPath })
      return
    }
    const next = workers.find((entry) => entry.dispatchId === id)
    if (host && next) {
      openNativeChatWorkerPreview(host.paneKey, {
        worker: next,
        target: preview.target,
        prompt: ''
      })
    }
  }
  return (
    <NativeChatSubagentSheetHeader
      chain={[worker.dispatchId, ...(preview.childPath ?? [])]}
      entries={entries}
      subagentRows={transcript?.subagentRows ?? NO_SUBAGENT_ROWS}
      parents={transcript?.parents}
      onOpen={select}
      controls={{
        titleId,
        stop,
        showWaiting: select,
        waiting: worker.pendingQuestion ? worker.dispatchId : undefined
      }}
      actions={
        <NativeChatEventOpenButton
          name={t('components.native-chat.visualOpenInNewTab', 'Open in new tab')}
          onOpen={() => {
            void openOrchestrationDispatch(
              `dispatch:${worker.dispatchId}`,
              worker.title,
              preview.target
            )
          }}
        />
      }
    />
  )
}
