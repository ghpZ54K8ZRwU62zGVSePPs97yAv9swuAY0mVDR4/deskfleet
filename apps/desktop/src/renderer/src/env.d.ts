/// <reference types="vite/client" />
import type { HostApi } from "@deskfleet/client/desktop-api"
import type { DesktopIpcBridge, RemoteControlMiniIpcBridge } from "../../shared/ipc-events.ts"

declare global {
  interface Window {
    __deskfleetIpc: DesktopIpcBridge
    __deskfleetRemoteControlMini: RemoteControlMiniIpcBridge
    deskfleet?: HostApi
  }
}

export {}
