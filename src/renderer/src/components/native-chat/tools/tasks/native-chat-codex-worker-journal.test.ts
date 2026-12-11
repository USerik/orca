import { expect, it } from 'vitest'
import type {
  AgentJournalItemBody,
  AgentJournalRenderItem
} from '../../../../../../shared/agent-session/journal/agent-session-journal-types'
import { codexWorkerDispatchJournal } from './native-chat-codex-worker-journal'

function task(dispatchId: string, prompt: string): AgentJournalItemBody {
  return {
    kind: 'message',
    role: 'user',
    blocks: [{ type: 'text', text: prompt }],
    from: {
      kind: 'agent',
      senders: [],
      orchestration: { message: 'task', dispatchId, runId: 'run', taskId: dispatchId }
    }
  }
}

it('scopes a reused Codex session to the selected dispatch, including its Stop turn', () => {
  const journal: AgentJournalRenderItem[] = []
  function append(itemId: string, body: AgentJournalItemBody, turnItemId?: string): void {
    const sequence = journal.length + 1
    journal.push({
      itemId,
      revision: 1,
      observedAt: sequence,
      sequence,
      body,
      ...(turnItemId ? { turnScope: { kind: 'turn', turnItemId } } : {})
    })
  }
  append('first-prompt', task('first', 'Say hello'))
  append('first-turn', {
    kind: 'turn',
    turnId: 'provider-first',
    userItemId: 'first-prompt',
    state: 'completed'
  })
  append(
    'first-answer',
    {
      kind: 'message',
      role: 'assistant',
      blocks: [{ type: 'text', text: 'Hello' }]
    },
    'first-turn'
  )
  append('second-prompt', task('second', 'Check the registry'))
  append('second-turn', {
    kind: 'turn',
    turnId: 'provider-second',
    userItemId: 'second-prompt',
    state: 'running'
  })
  append(
    'second-command',
    {
      kind: 'tool-call',
      name: 'Bash',
      state: 'running',
      input: { command: 'rg registry' }
    },
    'second-turn'
  )

  const first = codexWorkerDispatchJournal(journal, 'first')
  expect([first.prompt, first.turnId, first.rows.map((row) => row.id)]).toEqual([
    'Say hello',
    'provider-first',
    ['first-answer']
  ])
  const second = codexWorkerDispatchJournal(journal, 'second')
  expect([second.prompt, second.turnId, second.rows.map((row) => row.id)]).toEqual([
    'Check the registry',
    'provider-second',
    ['second-command']
  ])
  const unknown = codexWorkerDispatchJournal(journal, 'unknown')
  expect(unknown.turnId).toBeUndefined()
  expect(unknown.rows).toEqual([])
})
