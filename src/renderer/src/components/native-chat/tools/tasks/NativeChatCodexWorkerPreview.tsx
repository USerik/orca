import { useMemo } from 'react'
import { X } from 'lucide-react'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { useBotTranscriptFollow } from '@/components/bots/use-bot-transcript-follow'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import { openOrchestrationDispatch } from '@/lib/agent-session/open/open-agent-message-sender'
import {
  sessionWorkerLook,
  sessionWorkerRestingLabel
} from '@/lib/orchestration-session-worker-status'
import { getWorktreeStatusLabel } from '@/lib/workspace/activity/worktree-status'
import { projectStructuredItemToNativeChat } from '../../../../../../shared/agent-session/view/structured-agent-session-projection'
import type { RuntimeClientTarget } from '../../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { nativeChatProseToMarkdown } from '../../../../../../shared/native-chat/transcript/row-content/native-chat-prose'
import { NativeChatLoadingCue } from '../../host-access/NativeChatLoadingCue'
import { NativeChatMarkdown } from '../../markdown/NativeChatMarkdown'
import { NativeChatCodeBlock } from '../../markdown/code/NativeChatCodeBlock'
import { NativeChatEventOpenButton } from '../../messages/events/NativeChatEventOpenButton'
import { NativeChatTranscriptColumn } from '../../NativeChatTranscriptColumn'
import { NativeChatTranscriptViewport } from '../../NativeChatTranscriptViewport'
import { useNativeChatWorkers } from '../../native-chat-workers-context'
import { useStructuredAgentSessionRead } from '../../session/structured/read/use-structured-agent-session-read'
import {
  NATIVE_CHAT_SUBAGENT_SHEET_CLOSE_ATTRIBUTE,
  type NativeChatWorkerPreview
} from '../../subagents/native-chat-open-subagent'
import { NativeChatSubagentPrompt } from '../../subagents/NativeChatSubagentPrompt'
import { SubagentElapsed } from '../../subagents/NativeChatSubagentRun'
import { NativeChatToolRun } from '../runs/NativeChatToolRun'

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
  prompt,
  dispatchId
}: {
  sessionId: string
  target: RuntimeClientTarget
  isVisible: boolean
  prompt: string
  dispatchId: string
}): React.JSX.Element {
  const t = useTranslate()
  const { state } = useStructuredAgentSessionRead({
    sessionId,
    target,
    isVisible,
    isViewed: false,
    showsReplyText: true,
    showsPromptSuggestions: false
  })
  const rows = useMemo(
    () =>
      state.items.flatMap((item) => {
        const message = projectStructuredItemToNativeChat(item)
        if (!message || message.agentId || message.role === 'user') {
          return []
        }
        const text = message.role === 'assistant' ? nativeChatProseToMarkdown(message.blocks) : ''
        const tools = message.blocks.filter(
          (block) => block.type === 'tool-call' || block.type === 'tool-result'
        )
        const turnItemId = item.turnScope?.kind === 'turn' ? item.turnScope.turnItemId : undefined
        return text || tools.length ? [{ id: message.id, turnItemId, text, tools }] : []
      }),
    [state.items]
  )
  const isWorking = state.working === true
  const {
    scrollRef,
    contentRef,
    scrollerProps,
    toolRunScroll,
    forwardedGesture,
    showJump,
    jumpToLatest
  } = useBotTranscriptFollow({ itemCount: rows.length, isWorking, isVisible })
  const latestTurnItemId = state.latestTurn?.itemId
  return (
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
        {prompt ? <NativeChatSubagentPrompt agentId={dispatchId} prompt={prompt} /> : null}
        {rows.map(({ id, turnItemId, text, tools }) => (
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
                activeTurnIsWorking={
                  isWorking && (!latestTurnItemId || !turnItemId || turnItemId === latestTurnItemId)
                    ? undefined
                    : false
                }
              />
            ) : null}
          </div>
        ))}
        {state.status === 'error' ? (
          <JournalUnavailable />
        ) : state.status === 'idle' || state.status === 'loading' ? (
          <NativeChatLoadingCue />
        ) : isWorking ? (
          <div role="status" className="flex items-center gap-2 text-sm text-chat-foreground-faint">
            <LoadingSpinner className="size-3" />
            {t('components.native-chat.status.working', 'Working…')}
          </div>
        ) : null}
      </NativeChatTranscriptColumn>
    </NativeChatTranscriptViewport>
  )
}

/** Reads the worker's existing Codex journal in the coordinator's subagent sheet. */
export function NativeChatCodexWorkerPreview({
  preview,
  isVisible,
  titleId,
  onClose
}: {
  preview: NativeChatWorkerPreview
  isVisible: boolean
  titleId: string
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const worker =
    useNativeChatWorkers().find((entry) => entry.dispatchId === preview.worker.dispatchId) ??
    preview.worker
  const look = sessionWorkerLook(worker)
  const status =
    worker.state === 'working'
      ? sessionWorkerRestingLabel(look, 'Claude')
      : getWorktreeStatusLabel(look.status)
  const hostEnvironmentId = worker.hostEnvironmentId
  const target = useMemo<RuntimeClientTarget | null>(() => {
    if (worker.host === 'local') {
      return preview.target
    }
    // A paired coordinator's environment IDs name its own pairings, not the desktop's.
    return preview.target.kind === 'local' && hostEnvironmentId
      ? { kind: 'environment', environmentId: hostEnvironmentId }
      : null
  }, [worker.host, preview.target, hostEnvironmentId])

  return (
    <>
      <header className="flex shrink-0 items-start gap-2 border-b border-border/60 py-2 pr-2 pl-4">
        <div className="min-w-0 flex-1">
          <h2
            id={titleId}
            className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-chat-foreground"
          >
            <span className="shrink-0">
              <AgentTypeIcon agentType="codex" />
            </span>
            <span className="truncate">{worker.title}</span>
          </h2>
          <div className="truncate pl-[18px] text-xs text-chat-foreground-faint tabular-nums">
            <span aria-live="polite">{status}</span>
            {worker.state === 'working' || worker.settledAt !== null ? (
              <span aria-hidden>
                {' · '}
                <SubagentElapsed
                  startedAt={worker.startedAt}
                  settledAt={worker.settledAt}
                  counting={isVisible && worker.state === 'working'}
                />
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex h-6 shrink-0 items-center gap-1">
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
          <Button
            {...{ [NATIVE_CHAT_SUBAGENT_SHEET_CLOSE_ATTRIBUTE]: '' }}
            type="button"
            size="icon-xs"
            variant="ghost"
            aria-label={t('components.native-chat.subagents.close', 'Close')}
            onClick={onClose}
          >
            <X aria-hidden className="size-4" />
          </Button>
        </div>
      </header>
      {target && worker.chatSessionId ? (
        <WorkerTranscript
          sessionId={worker.chatSessionId}
          target={target}
          isVisible={isVisible}
          prompt={preview.prompt}
          dispatchId={worker.dispatchId}
        />
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek">
          <NativeChatTranscriptColumn className="flex flex-col gap-3 py-3">
            {preview.prompt ? (
              <NativeChatSubagentPrompt agentId={worker.dispatchId} prompt={preview.prompt} />
            ) : null}
            <JournalUnavailable />
          </NativeChatTranscriptColumn>
        </div>
      )}
    </>
  )
}
