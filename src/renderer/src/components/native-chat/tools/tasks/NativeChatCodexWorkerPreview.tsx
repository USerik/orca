import { useContext, useMemo } from 'react'
import { useBotTranscriptFollow } from '@/components/bots/use-bot-transcript-follow'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { RuntimeClientTarget } from '../../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { normalizeSubagentState } from '../../../../../../shared/native-chat/transcript/subagents/native-chat-subagent-summary'
import { nativeChatTranscriptOuterClass } from '../../appearance/native-chat-appearance-style'
import { NativeChatLoadingCue } from '../../host-access/NativeChatLoadingCue'
import { NativeChatMarkdown } from '../../markdown/NativeChatMarkdown'
import { NativeChatCodeBlock } from '../../markdown/code/NativeChatCodeBlock'
import { NativeChatTurnActivityLine } from '../../messages/reasoning/NativeChatTurnActivityLine'
import { NativeChatTranscriptColumn } from '../../NativeChatTranscriptColumn'
import { NativeChatTranscriptViewport } from '../../NativeChatTranscriptViewport'
import { useNativeChatWorkers } from '../../native-chat-workers-context'
import { useStructuredAgentSessionMutate } from '../../session/structured/writes/use-structured-agent-session-mutate'
import { useStructuredAgentSessionStopPress } from '../../session/structured/writes/use-structured-agent-session-stop-press'
import {
  openNativeChatWorkerPreview,
  type NativeChatWorkerPreview
} from '../../subagents/native-chat-open-subagent'
import { nativeChatSubagentHandoff } from '../../subagents/native-chat-subagent-handoff'
import { nativeChatSubagentHeads } from '../../subagents/native-chat-subagent-scope'
import { NativeChatSubagentHead } from '../../subagents/NativeChatSubagentHead'
import { NativeChatSubagentRun } from '../../subagents/NativeChatSubagentRun'
import { NativeChatSubagentPrompt } from '../../subagents/NativeChatSubagentPrompt'
import { NativeChatSubagentSheetHost } from '../../subagents/NativeChatSubagentSheetLayer'
import { NativeChatToolRun } from '../runs/NativeChatToolRun'
import { sayBackgroundTaskTranslated as sayTask } from './background-task-words-text'
import {
  codexWorkerTranscriptRows,
  useCodexWorkerDispatchJournal,
  useCodexWorkerJournalTarget
} from './native-chat-codex-worker-journal'
import { codexWorkerSubagentTranscript } from './native-chat-codex-worker-subagents'
import {
  codexDispatchChildActivity,
  codexDispatchChildren
} from './native-chat-codex-dispatch-children'
import { NativeChatCodexDispatchChildRow } from './NativeChatCodexDispatchChildRow'
import { NativeChatCodexWorkerSheetHeader } from './NativeChatCodexWorkerSheetHeader'

type PreviewProps = {
  preview: NativeChatWorkerPreview
  isVisible: boolean
  titleId: string
  onClose: () => void
}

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

function WorkerTranscript({
  sessionId,
  target,
  isVisible,
  preview,
  ...header
}: PreviewProps & { sessionId: string; target: RuntimeClientTarget }): React.JSX.Element {
  const t = useTranslate()
  const { dispatchId } = preview.worker
  const host = useContext(NativeChatSubagentSheetHost)
  const childId = preview.childPath?.at(-1)
  const journal = useCodexWorkerDispatchJournal(sessionId, target, dispatchId, isVisible)
  const { prompt, turnItems, working, turnId, taskFound, read } = journal
  const dispatchChildren = childId === undefined ? codexDispatchChildren(turnItems, preview) : null
  const transcript = useMemo(
    () => codexWorkerSubagentTranscript(turnItems, dispatchId),
    [turnItems, dispatchId]
  )
  const { conversation, subagentRows, entries } = transcript
  const child = childId === undefined ? undefined : entries.get(childId)
  const messages =
    childId === undefined
      ? conversation
      : (subagentRows.get(childId) ?? []).map(({ message }) => message)
  const rows = codexWorkerTranscriptRows(messages)
  const heads = nativeChatSubagentHeads(messages, subagentRows, entries, childId ?? null)
  const scopeWorking =
    childId === undefined ? working : child && normalizeSubagentState(child.state) === 'working'
  const canStop =
    childId === undefined &&
    working &&
    (preview.parent !== undefined || preview.worker.state === 'working') &&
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
  } = useBotTranscriptFollow({
    itemCount: rows.length + heads.length,
    isWorking: scopeWorking === true,
    isVisible
  })
  const taskPrompt =
    childId === undefined
      ? prompt || preview.prompt
      : nativeChatSubagentHandoff({
          agentId: childId,
          journalItems: turnItems,
          conversation,
          subagentRows
        }).prompt
  const childReply =
    child && !scopeWorking && !rows.some((row) => row.text) ? child.lastMessage : undefined
  function openChild(id: string): void {
    if (host) {
      openNativeChatWorkerPreview(host.paneKey, {
        ...preview,
        childPath: [...(preview.childPath ?? []), id]
      })
    }
  }
  return (
    <>
      <NativeChatCodexWorkerSheetHeader
        {...header}
        preview={
          preview.parent
            ? { ...preview, worker: codexDispatchChildActivity(preview.worker, journal) }
            : preview
        }
        transcript={transcript}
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
        memoryKey={`worker-preview:${dispatchId}:${childId ?? ''}`}
      >
        <div className={nativeChatTranscriptOuterClass(false, true)}>
          <NativeChatTranscriptColumn ref={contentRef}>
            {taskPrompt ? (
              <NativeChatSubagentPrompt agentId={childId ?? dispatchId} prompt={taskPrompt} />
            ) : null}
            {rows.map(({ id, text, tools, groups }) => {
              const dispatch = dispatchChildren?.get(id)
              if (dispatch) {
                return (
                  <NativeChatCodexDispatchChildRow
                    key={id}
                    rowId={id}
                    preview={dispatch}
                    target={target}
                    isVisible={isVisible}
                  />
                )
              }
              return (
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
                      activeTurnIsWorking={scopeWorking ? undefined : false}
                    />
                  ) : null}
                  {groups.map((block) => (
                    <NativeChatSubagentRun
                      key={block.groupId}
                      block={block}
                      disclosureId={id}
                      onOpenSubagent={openChild}
                    />
                  ))}
                </div>
              )
            })}
            {heads.map(({ agentId, entry }) => (
              <NativeChatSubagentHead
                key={agentId}
                agentId={agentId}
                entry={entry}
                onOpen={openChild}
              />
            ))}
            {childReply ? (
              <NativeChatMarkdown
                content={childReply}
                variant="document"
                renderCodeBlock={NativeChatCodeBlock}
                className="text-sm"
              />
            ) : null}
            {read.state.status === 'idle' || read.state.status === 'loading' ? (
              <NativeChatLoadingCue />
            ) : read.state.status === 'error' || (!taskFound && read.state.hasOlder) ? (
              <JournalUnavailable />
            ) : scopeWorking ? (
              <NativeChatTurnActivityLine
                line={{
                  thinking: false,
                  stopping: false,
                  activityText: null,
                  waitingFor: null,
                  reasoning: null
                }}
              />
            ) : null}
          </NativeChatTranscriptColumn>
        </div>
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
      <NativeChatCodexWorkerSheetHeader
        preview={current}
        titleId={props.titleId}
        onClose={props.onClose}
      />
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek">
        <div className={nativeChatTranscriptOuterClass(false, true)}>
          <NativeChatTranscriptColumn>
            {preview.prompt ? (
              <NativeChatSubagentPrompt agentId={worker.dispatchId} prompt={preview.prompt} />
            ) : null}
            <JournalUnavailable />
          </NativeChatTranscriptColumn>
        </div>
      </div>
    </>
  )
}
