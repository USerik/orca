import { useContext, useMemo } from 'react'
import { useBotTranscriptFollow } from '@/components/bots/use-bot-transcript-follow'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import { openOrchestrationDispatch } from '@/lib/agent-session/open/open-agent-message-sender'
import type { RuntimeClientTarget } from '../../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { NativeChatLoadingCue } from '../../host-access/NativeChatLoadingCue'
import { NativeChatMarkdown } from '../../markdown/NativeChatMarkdown'
import { NativeChatCodeBlock } from '../../markdown/code/NativeChatCodeBlock'
import { NativeChatEventOpenButton } from '../../messages/events/NativeChatEventOpenButton'
import { NativeChatTranscriptColumn } from '../../NativeChatTranscriptColumn'
import { NativeChatTranscriptViewport } from '../../NativeChatTranscriptViewport'
import { useNativeChatWorkers } from '../../native-chat-workers-context'
import { useStructuredAgentSessionMutate } from '../../session/structured/writes/use-structured-agent-session-mutate'
import { useStructuredAgentSessionStopPress } from '../../session/structured/writes/use-structured-agent-session-stop-press'
import {
  openNativeChatWorkerPreview,
  type NativeChatWorkerPreview
} from '../../subagents/native-chat-open-subagent'
import { NativeChatSubagentPrompt } from '../../subagents/NativeChatSubagentPrompt'
import { NativeChatSubagentSheetHeader } from '../../subagents/NativeChatSubagentSheetHeader'
import { NativeChatSubagentSheetHost } from '../../subagents/NativeChatSubagentSheetLayer'
import { NativeChatToolRun } from '../runs/NativeChatToolRun'
import { sayBackgroundTaskTranslated as sayTask } from './background-task-words-text'
import {
  codexWorkerSubagentEntry,
  useCodexWorkerDispatchJournal,
  useCodexWorkerJournalTarget
} from './native-chat-codex-worker-journal'

type PreviewProps = {
  preview: NativeChatWorkerPreview
  isVisible: boolean
  titleId: string
  onClose: () => void
}

const NO_SUBAGENT_ROWS = new Map()

function JournalUnavailable(): React.JSX.Element {
  const t = useTranslate()
  return (
    <p className="text-sm text-chat-foreground-faint" role="status">
      {t(
        'components.native-chat.codexWorkers.journalUnavailable',
        'Open the Codex chat to view its activity.'
      )}
    </p>
  )
}

function WorkerSheetHeader({
  preview,
  titleId,
  onClose,
  stop
}: Omit<PreviewProps, 'isVisible'> & { stop?: React.ReactNode }): React.JSX.Element {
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
    return byId
  }, [worker, workers])
  function select(id: string | null): void {
    if (id === null) {
      onClose()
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
      chain={[worker.dispatchId]}
      entries={entries}
      subagentRows={NO_SUBAGENT_ROWS}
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

function WorkerTranscript({
  sessionId,
  target,
  isVisible,
  preview,
  ...header
}: PreviewProps & { sessionId: string; target: RuntimeClientTarget }): React.JSX.Element {
  const t = useTranslate()
  const { dispatchId } = preview.worker
  const { prompt, rows, working, turnId, taskFound, read } = useCodexWorkerDispatchJournal(
    sessionId,
    target,
    dispatchId,
    isVisible
  )
  const canStop =
    working &&
    preview.worker.state === 'working' &&
    read.readCurrent &&
    read.state.fence !== null &&
    Boolean(turnId)
  const { mutate } = useStructuredAgentSessionMutate({
    sessionId,
    target,
    enabled: canStop,
    stateRef: { current: { fence: read.state.fence } }
  })
  const press = useStructuredAgentSessionStopPress(sessionId)
  const {
    scrollRef,
    contentRef,
    scrollerProps,
    toolRunScroll,
    forwardedGesture,
    showJump,
    jumpToLatest
  } = useBotTranscriptFollow({ itemCount: rows.length, isWorking: working, isVisible })
  const taskPrompt = prompt || preview.prompt
  return (
    <>
      <WorkerSheetHeader
        {...header}
        preview={preview}
        stop={
          canStop && turnId ? (
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={press.pressed}
              onClick={() => {
                void press.track(() =>
                  mutate('agentSession.cancel', 'agentSession.cancel', { turnId })
                )
              }}
            >
              {press.pressed
                ? t('components.native-chat.status.stopping', 'Stopping…')
                : sayTask('stop')}
            </Button>
          ) : null
        }
      />
      <NativeChatTranscriptViewport
        scrollRef={scrollRef}
        scrollerProps={scrollerProps}
        toolRunScroll={toolRunScroll}
        forwardedGesture={forwardedGesture}
        showJump={showJump}
        onJump={jumpToLatest}
        memoryKey={`worker-preview:${dispatchId}`}
      >
        <NativeChatTranscriptColumn ref={contentRef} className="flex flex-col gap-3 py-3">
          {taskPrompt ? (
            <NativeChatSubagentPrompt agentId={dispatchId} prompt={taskPrompt} />
          ) : null}
          {rows.map(({ id, text, tools }) => (
            <div key={id} data-native-chat-row={id}>
              {text ? (
                <NativeChatMarkdown
                  rowKey={id}
                  content={text}
                  variant="document"
                  renderCodeBlock={NativeChatCodeBlock}
                  className="text-sm"
                />
              ) : null}
              {tools.length ? (
                <NativeChatToolRun
                  blocks={tools}
                  disclosureId={id}
                  expandSignal={false}
                  followsProse={Boolean(text)}
                  activeTurnIsWorking={working ? undefined : false}
                />
              ) : null}
            </div>
          ))}
          {read.state.status === 'idle' || read.state.status === 'loading' ? (
            <NativeChatLoadingCue />
          ) : read.state.status === 'error' || (!taskFound && read.state.hasOlder) ? (
            <JournalUnavailable />
          ) : working ? (
            <div
              role="status"
              className="flex items-center gap-2 text-sm text-chat-foreground-faint"
            >
              <LoadingSpinner className="size-3" />
              {t('components.native-chat.status.working', 'Working…')}
            </div>
          ) : null}
        </NativeChatTranscriptColumn>
      </NativeChatTranscriptViewport>
    </>
  )
}

/** Hosted Codex work uses the same sheet as a provider subagent, scoped to one dispatched task. */
export function NativeChatCodexWorkerPreview(props: PreviewProps): React.JSX.Element {
  const { preview } = props
  const worker =
    useNativeChatWorkers().find((entry) => entry.dispatchId === preview.worker.dispatchId) ??
    preview.worker
  const target = useCodexWorkerJournalTarget(worker, preview.target)
  const current = { ...preview, worker }
  return target && worker.chatSessionId ? (
    <WorkerTranscript
      {...props}
      preview={current}
      sessionId={worker.chatSessionId}
      target={target}
    />
  ) : (
    <>
      <WorkerSheetHeader preview={current} titleId={props.titleId} onClose={props.onClose} />
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek">
        <NativeChatTranscriptColumn className="flex flex-col gap-3 py-3">
          {preview.prompt ? (
            <NativeChatSubagentPrompt agentId={worker.dispatchId} prompt={preview.prompt} />
          ) : null}
          <JournalUnavailable />
        </NativeChatTranscriptColumn>
      </div>
    </>
  )
}
