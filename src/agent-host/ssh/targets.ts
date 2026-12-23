// Target resolution and entry formatting helpers shared by SSH tools.

import { serverHasAgentForward, sshServersCalled, type ManagedSshServer } from '@shared/ssh-vault'
import type { SshEntryTarget } from '@shared/thread'

export function formatEndpoint(server: ManagedSshServer): string {
  return `${server.username}@${server.host}:${server.port}`
}

export function toEntryTargets(
  servers: readonly ManagedSshServer[],
  allServers: readonly ManagedSshServer[],
): SshEntryTarget[] {
  const byId = new Map(allServers.map((s) => [s.id, s]))
  return servers.map((s) => {
    const jumpAlias = s.jumpServerId ? byId.get(s.jumpServerId)?.alias : s.proxyJump
    return {
      id: s.id,
      alias: s.alias,
      ...(s.name ? { name: s.name } : {}),
      endpoint: formatEndpoint(s),
      tier: s.tier,
      ...(jumpAlias ? { jumpAlias } : {}),
      ...(serverHasAgentForward(s) ? { agentForward: true } : {}),
    }
  })
}

/**
 * Why a call that names a server in `server` or `servers` cannot go on: several servers have that
 * name, and only the user knows which one is meant. Null when every name is clear.
 */
export function ambiguousSshTargets(
  servers: readonly ManagedSshServer[],
  args: Record<string, unknown>,
): string | null {
  const named = [args.server, ...(Array.isArray(args.servers) ? args.servers : [])]
  for (const selector of named) {
    if (typeof selector !== 'string' || /^\s*group:/i.test(selector)) continue
    const called = sshServersCalled(servers, selector)
    if (called.length < 2) continue
    const list = called.map((s) => `alias ${s.alias}, user ${s.username}, id ${s.id}`).join('; ')
    return (
      `${JSON.stringify(selector.trim())} is ambiguous: ${called.length} managed SSH servers have ` +
      `that name (${list}). Nothing was done. Ask the user which one they mean, then call again ` +
      'with its id.'
    )
  }
  return null
}
