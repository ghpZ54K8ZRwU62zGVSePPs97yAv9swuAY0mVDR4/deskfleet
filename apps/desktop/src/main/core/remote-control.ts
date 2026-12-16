import type { CentralApi, TeamMember } from "@deskfleet/client/central"
import type { ActiveDesktopController } from "@deskfleet/protocol/control"
import type { LocalAgentController } from "../local-agent-controller.ts"
import {
  createRemoteControlMiniController,
  type RemoteControlMiniController,
  type ResolvedRemoteControlPerson,
} from "./remote-control-mini-window.ts"

export interface RemoteControlMiniInstallation {
  close(): void
}

/** Resolves controller user IDs to team-member names through the signed-in account. */
export function createRemoteControlPersonResolver(
  central: Pick<CentralApi, "members" | "status" | "onEvent">,
): (controller: ActiveDesktopController) => Promise<ResolvedRemoteControlPerson | undefined> {
  const teams = new Map<string, Promise<TeamMember[]>>()
  if (typeof central.onEvent === "function") {
    central.onEvent(event => {
      if (event.type === "accountChanged") teams.clear()
    })
  }
  return async controller => {
    try {
      let members = teams.get(controller.teamId)
      if (!members) {
        const request = central.members(controller.teamId)
        teams.set(controller.teamId, request)
        void request.catch(() => { if (teams.get(controller.teamId) === request) teams.delete(controller.teamId) })
        members = request
      }
      const member = (await members).find(item => item.userId === controller.userId)
      if (member) return { name: member.name, ...(member.email ? { email: member.email } : {}) }
    } catch { /* Signed-out or offline hosts still show a generic indicator. */ }
    try {
      const account = await central.status()
      if (account.user?.id === controller.userId) {
        return { name: account.user.name, ...(account.user.email ? { email: account.user.email } : {}) }
      }
    } catch { /* The account status is optional for the fallback label. */ }
    return undefined
  }
}

/** Shows the real Electron indicator whenever the local daemon reports active desktop control. */
export function createRemoteControlMiniWindowHost(options: {
  central: Pick<CentralApi, "members" | "status" | "onEvent">
  localAgent: Pick<LocalAgentController, "desktopControllers" | "onDesktopControllersChanged">
  createController?: (resolvePerson: (controller: ActiveDesktopController) => Promise<ResolvedRemoteControlPerson | undefined>) => RemoteControlMiniController
}): RemoteControlMiniInstallation {
  const resolver = createRemoteControlPersonResolver(options.central)
  const controller = (options.createController ?? (resolvePerson => createRemoteControlMiniController({ resolvePerson })))(resolver)
  const publish = (controllers: ActiveDesktopController[]) => controller.update(controllers)
  const localAgent = options.localAgent
  if (typeof localAgent?.onDesktopControllersChanged !== "function") {
    return { close() { controller.close() } }
  }
  publish(localAgent.desktopControllers ?? [])
  const unsubscribe = localAgent.onDesktopControllersChanged(publish)
  return {
    close() {
      unsubscribe()
      controller.close()
    },
  }
}
