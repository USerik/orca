import { useContext } from 'react'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { useTranslate } from '@/i18n/use-translate'
import { openOrchestrationDispatch } from '@/lib/agent-session/open/open-agent-message-sender'
import {
  sessionWorkerLook,
  sessionWorkerRestingLabel
} from '@/lib/orchestration-session-worker-status'
import { getWorktreeStatusLabel } from '@/lib/workspace/activity/worktree-status'
import type { RuntimeClientTarget } from '../../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { agentMessageTranscriptText } from '../../../../../../shared/agent-session/view/messages/agent-message-display-text'
import { NativeChatEventOpenButton } from '../../messages/events/NativeChatEventOpenButton'
import { NativeChatEventRow } from '../../messages/events/NativeChatEventRow'
import { NativeChatMarkdown } from '../../markdown/NativeChatMarkdown'
import { NativeChatCodeBlock } from '../../markdown/code/NativeChatCodeBlock'
import type { NativeChatCodexWorkerStart } from '../../conversation/slots/native-chat-codex-worker-slots'
import { NativeChatSubagentSheetHost } from '../../subagents/NativeChatSubagentSheetLayer'
import { openNativeChatWorkerPreview } from '../../subagents/native-chat-open-subagent'

const WORKER_BADGES = {
  needsYou: 'needs-input',
  working: 'running',
  failed: 'failed',
  idle: null
} as const

function CodexWorkerRow({
  start: { message, worker },
  target
}: {
  start: NativeChatCodexWorkerStart
  target?: RuntimeClientTarget
}): React.JSX.Element {
  const t = useTranslate()
  const host = useContext(NativeChatSubagentSheetHost)
  const look = sessionWorkerLook(worker)
  const status =
    worker.state === 'working'
      ? sessionWorkerRestingLabel(look, 'Claude')
      : getWorktreeStatusLabel(look.status)
  const badge = worker.state === 'completed' ? 'done' : WORKER_BADGES[look.group]
  const prompt = agentMessageTranscriptText(message.blocks, message.from)
  const detail = worker.summary || worker.progressNote || prompt
  return (
    <NativeChatEventRow
      icon={<AgentTypeIcon agentType="codex" />}
      badge={badge}
      label={`${worker.title}, ${status}`}
      timestamp={worker.startedAt}
      disclosureKey={`codex-worker:${worker.dispatchId}`}
      action={
        target ? (
          <NativeChatEventOpenButton
            name={t('components.native-chat.backgroundTasks.openAgent', 'Open {{value0}}', {
              value0: worker.title
            })}
            onOpen={() => {
              if (host) {
                openNativeChatWorkerPreview(host.paneKey, { worker, target, prompt })
              } else {
                void openOrchestrationDispatch(
                  `dispatch:${worker.dispatchId}`,
                  worker.title,
                  target
                )
              }
            }}
          />
        ) : null
      }
      details={
        detail ? (
          <NativeChatMarkdown
            rowKey={message.id}
            content={detail}
            variant="document"
            renderCodeBlock={NativeChatCodeBlock}
            className="text-sm"
          />
        ) : null
      }
    >
      <span className="text-chat-foreground">{worker.title}</span>
      <span className="shrink-0 text-xs">{status}</span>
    </NativeChatEventRow>
  )
}

export function NativeChatCodexWorkerRun({
  starts,
  target
}: {
  starts: readonly NativeChatCodexWorkerStart[]
  target?: RuntimeClientTarget
}): React.JSX.Element {
  const t = useTranslate()
  const rows = starts.map((start) => (
    <CodexWorkerRow key={start.worker.dispatchId} start={start} target={target} />
  ))
  if (rows.length === 1) {
    return rows[0]!
  }
  const title = t('components.native-chat.codexWorkers.count', '{{count}} Codex workers', {
    count: rows.length,
    defaultValue_one: '{{count}} Codex worker'
  })
  return (
    <NativeChatEventRow
      icon={<AgentTypeIcon agentType="codex" />}
      label={title}
      disclosureKey={`codex-workers:${starts[0]!.worker.dispatchId}`}
      chevronInline
      detailsAreRows
      details={rows}
    >
      <span className="text-chat-foreground">{title}</span>
    </NativeChatEventRow>
  )
}
