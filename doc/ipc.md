Dark1HGL uses the same typed Electron IPC path as the current Heroic code.

- `contextIsolation` is on, so the frontend does not call `ipcRenderer` directly. Each channel is exposed on `window.api`.
- Channel types live in `src/common/types/ipc.ts`: `SyncIPCFunctions` for fire-and-forget calls, `AsyncIPCFunctions` for request/response calls, and `FrontendMessages` for backend-to-frontend pushes.
- The backend registers handlers with `addHandler()`, `addListener()`, or `sendFrontendMessage()` from `src/backend/ipc.ts`.
- The preload side exposes those channels from `src/preload/api/` with `makeHandlerInvoker()`, `makeListenerCaller()`, and `frontendListenerSlot()` in `src/preload/ipc.ts`.
- Frontend code calls `window.api.yourFunction()`.

See [Context Isolation](https://www.electronjs.org/docs/latest/tutorial/context-isolation).
