import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SshExecEntry } from '@shared/thread'
import { TooltipProvider } from '@renderer/components/ui/tooltip'
import { SshExecEntry as SshExecCard } from '@renderer/features/session/entries/ssh-exec-entry'
import { applyLanguage } from '@renderer/lib/i18n'
import { useThreadsStore } from '@renderer/stores/threads'
import { seedStores } from './fixtures'

const SESSION = 'running'

const entryOf = (progress?: SshExecEntry['progress']): SshExecEntry => ({
  kind: 'ssh_exec',
  id: 'exec-1',
  targets: ['web-1', 'web-2'].map((alias) => ({
    id: `id-${alias}`,
    alias,
    endpoint: `${alias}.example`,
    tier: 'standard',
  })),
  command: 'uptime',
  hasProduction: false,
  highRiskMatches: [],
  defaultCanary: true,
  canaryTargetAlias: 'web-1',
  fullAccessOverride: false,
  expiresAt: null,
  phase: 'canary_running',
  ...(progress ? { progress } : {}),
  outcome: null,
  after: null,
})

function show(entry: SshExecEntry): void {
  useThreadsStore.setState({
    replicas: { [SESSION]: { state: { order: [entry.id], byId: { [entry.id]: entry } } } },
  } as never)
}

beforeEach(() => {
  applyLanguage('en')
  seedStores()
})

afterEach(() => {
  cleanup()
  useThreadsStore.setState({ replicas: {} })
})

describe('The SSH trial run card', () => {
  it('names the server that runs, not the default one (#9766)', () => {
    show(entryOf())
    render(
      <TooltipProvider>
        <SshExecCard sessionId={SESSION} entryId="exec-1" agentName="Agent" />
      </TooltipProvider>,
    )
    expect(screen.getByText(/web-1/)).toBeTruthy()

    act(() => show(entryOf({ completed: 0, total: 2, currentAlias: 'web-2' })))
    expect(screen.getByText(/web-2/)).toBeTruthy()
    expect(screen.queryByText(/web-1/)).toBeNull()
  })

  it('shows SSH agent forwarding indicator on both exec approval and canary review cards only when enabled', () => {
    const baseApproval: SshExecEntry = {
      ...entryOf(),
      phase: 'pending_exec',
    }
    show(baseApproval)
    render(
      <TooltipProvider>
        <SshExecCard sessionId={SESSION} entryId="exec-1" agentName="Agent" />
      </TooltipProvider>,
    )
    expect(screen.queryByText('AGENT')).toBeNull()
    expect(screen.queryByText(/SSH agent forwarding is enabled/i)).toBeNull()

    const withAgentForward: SshExecEntry = {
      ...baseApproval,
      targets: [{ ...baseApproval.targets[0]!, agentForward: true }, baseApproval.targets[1]!],
    }
    act(() => show(withAgentForward))
    expect(screen.getByText('AGENT')).toBeTruthy()
    expect(screen.getByText(/whoever controls a marked server can use your keys/i)).toBeTruthy()

    const canaryReviewOff: SshExecEntry = {
      ...baseApproval,
      phase: 'pending_rollout',
      canaryResult: {
        serverId: 'id-web-1',
        alias: 'web-1',
        status: 'ok',
        exitCode: 0,
        stdout: 'up 10 days',
        stderr: '',
        durationMs: 120,
      },
    }
    act(() => show(canaryReviewOff))
    expect(screen.queryByText('AGENT')).toBeNull()
    expect(screen.queryByText(/SSH agent forwarding is enabled/i)).toBeNull()

    const canaryReviewOn: SshExecEntry = {
      ...canaryReviewOff,
      targets: [baseApproval.targets[0]!, { ...baseApproval.targets[1]!, agentForward: true }],
    }
    act(() => show(canaryReviewOn))
    expect(screen.getByText('AGENT')).toBeTruthy()
    expect(screen.getByText(/whoever controls a marked server can use your keys/i)).toBeTruthy()
  })
})
