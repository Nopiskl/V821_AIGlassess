# Phone communication

**English** · [中文](../../zh-CN/architecture/phone-communication.md)

The [companion](../../../Application/mobile-app/README.md) is a uni-app H5 client. The Linux development path is **H5 → HTTP bridge → Unix socket → C services in `lvgl-home`**. It handles notifications, file transfers and drafts. C owns pairing. A device integration must provide discovery, network connectivity and an entry point the client can reach.

## Identify the endpoints first

| Endpoints | Route | Responsibility |
| --- | --- | --- |
| H5 ↔ always-on UI service | `/api/host/rpc` → `data/bridge.sock` → [aiglass_phone.c](../../../Application/lvgl-home/aiglass_phone.c) | Phone protocol v2 for pairing, status, messages and files |
| Debug page ↔ software display | `/api/host/ui` → `ui.sock` → [main.c](../../../Application/host-debug/main.c) | Clicks, keys, editing and inspection. Frames come from `/api/host/frame.png` |
| Glasses → external services | [aiglass_http.c](../../../Application/lvgl-home/aiglass_http.c) sends HTTP(S) | Chat, recognition, translation, text browsing and downloads |
| JL ↔ `ai_glass_normal` | [main.c](../../../Application/aiglass-apps/apps/app/normal/main.c) and [normal.c](../../../Application/aiglass-apps/apps/app/normal/normal.c) use AGLink | `AG_MODE_NORMAL` is mode 5. Registers system information handling and sends synchronization messages |
| `ai_glass_download` ↔ controller and download client | [download.c](../../../Application/aiglass-apps/apps/app/download/download.c) | Coordinates Wi-Fi AP or P2P through AGLink, starts a separate file server and shares its address |

The last two rows run in [controlled mode](runtime-modes.md#controlled-transport). H5 pairing and file operations follow the first row. JL7016's Bluetooth role in the system design is separate from this H5 implementation.

## Tracing a request from H5 to C

1. [device.js](../../../Application/mobile-app/src/services/device.js) creates the shared device service and mirrors snapshots into Vue state. [host-device.js](../../../Application/mobile-app/src/services/host-device.js) handles discovery, pairing, polling and transfers. `rpc` attaches `credential` for bound operations. `hostRPC` sends JSON to same-origin `/api/host/rpc`.
2. `do_POST` in [bridge.py](../../../Application/host-debug/bridge.py) checks the origin, `X-Aiglass-Host: 1` header, content type and `RPC_OPS` allowlist. `unix_request` opens one local connection, writes one newline-terminated UTF-8 JSON request, reads one reply and closes.
3. `ag_phone_thread` in [aiglass_phone.c](../../../Application/lvgl-home/aiglass_phone.c) uses `poll` for up to four clients. `process_line` parses a request. `dispatch` checks credentials and routes by `op`. The phone thread does file I/O and forwards visible events through status or the result queue.
4. Check both HTTP status and JSON `ok`. HTTP 200 with `{"ok":false,"code":-13}` means the service replied and denied the operation, for example because of an invalid credential.

## First pairing and reconnection

The diagram omits the HTTP relay on each call. [aiglass_pairing.c](../../../Application/lvgl-home/aiglass_pairing.c) maintains the glasses-side binding.

```mermaid
sequenceDiagram
    participant H as H5 companion
    participant C as C phone service
    participant V as Glasses UI
    C-->>V: Local device ID and six-digit code
    H->>C: hello
    C-->>H: version, device_id, paired, capabilities
    Note over H,V: Compare IDs and type the code shown on the glasses
    H->>C: hello to recheck ID
    H->>C: pair with code
    C-->>H: Save binding and return credential
    par Glasses refresh
        V->>C: Read phone_paired in tick
        V->>V: Open menu
    and Companion refresh
        H->>C: status with credential
        C-->>H: Status and capabilities
        H->>C: list each of three directories
    end
```

- **Discovery.** H5 calls `hello` at an already reachable address. The [setup page](../../../Application/mobile-app/src/pages/setup/index.vue) and glasses show the first eight ID characters. H5 checks the full ID again before pairing. The six-digit code appears only on the glasses. Discovery performs no Bluetooth scanning or Wi-Fi provisioning.
- **Binding.** Each service instance retains one valid credential in `.phone-binding.json` alongside the device ID. H5 saves `v821-companion.host.v1` for the current origin. A different port or browser can have separate storage.
- **Presence.** H5 tries a saved binding at startup. With connections enabled, `device.tick` runs about every 350 ms and `refresh` requests `status` about every three seconds, checks the ID and refreshes three listings in parallel. The glasses consider a bound phone online for 15 seconds after valid communication. Each socket has a separate 30-second idle timeout.
- **Disconnect.** Losing the network preserves the binding. Unpairing revokes the credential and preserves files. If the phone loses its credential, remove the old binding from the pairing page on the glasses and pair again.

## What a successful reply means

| Operation | Acknowledged work | What happens next |
| --- | --- | --- |
| `notify` | Message queued, latest message and sequence updated | `tick` refreshes the footer. Queue saturation returns `-EAGAIN` |
| `input` | Chat or translation draft queued | `receive_result` opens `target` and fills the draft. Press Send on the glasses to start [HTTP](lvgl-home.md#following-a-chat-request) |
| `navigation` | Instruction, speed and distance copied into shared state | UI samples it periodically. H5 currently sends zero speed and distance |
| `put` / `get` | One chunk complete, next offset and `final` returned | Last upload chunk publishes the file. [blob-store.js](../../../Application/mobile-app/src/services/blob-store.js) saves completed downloads |

A 6,000-byte upload sends 4,096 bytes at `offset=0` and 1,904 at the returned `offset=4096` with `final=true`. `data_hex` uses hexadecimal characters. Offsets count raw bytes. The service writes `inbox/.incoming-<name>.part`, syncs the final chunk and publishes with `linkat`. An existing name causes a conflict. Resume from the acknowledged offset after pausing. Retry a failed transfer from the beginning. `abort_put` removes only unfinished uploads. Keep the source stable during downloads.

Files are limited to 32 MiB and listings to 32 entries per directory. See [phone protocol v2](../../../Application/lvgl-home/README.md#phone-protocol-v2) for fields, limits and CLI examples, and [files and transfers](host-simulator.md#9-files-and-transfers) for recovery.

## Connecting to a device

The supplied `bridge.py` is for host loopback development. The host `main.c` explicitly disables the phone TCP port.

| Client | Reusable parts | Integration work |
| --- | --- | --- |
| H5 | Pages, `hostRPC` semantics and the C service Unix socket | Supply discovery, connectivity, protected transport and an H5-accessible gateway. Meet the local same-UID check, retain same-origin paths or update the client address. Keep debug APIs private |
| TCP-capable client | Optional IPv4 listener and newline JSON, illustrated by [phone_client.py](../../../Application/lvgl-home/tools/phone_client.py) | Implement the client and discovery. Set `AIGLASS_PHONE_PORT`, `AIGLASS_PHONE_BIND` and a minimum 16-byte `AIGLASS_PHONE_TOKEN`. Include `token` on every call and the binding credential on application requests |

TCP defaults to disabled and the bind address defaults to `127.0.0.1`. Protect plaintext traffic before crossing networks. Both `media_control` and `wifi_provisioning` in `capabilities` are `false`. Remote capture and provisioning require additional protocol support.

## Troubleshooting

- `GET /api/host/health` issues `hello` on the service socket. Check an authenticated `status` for the binding.
- For a clickable preview with an offline companion, check `ui.sock` and `data/bridge.sock` independently, then the browser origin and binding.
- For a delivered draft with no AI reply, check confirmation on the glasses, `AIGLASS_CHAT_URL` and the server response.
- To add an operation, update H5, `RPC_OPS`, C `dispatch` and the protocol guide together. See [native tests](../../../Application/host-debug/tests/test_native.py) and [browser tests](../../../Application/host-debug/tests/host.spec.js).

[Architecture overview](README.md) · [Debug path](host-simulator.md#tracing-the-browser-to-c) · [LVGL UI and services](lvgl-home.md)
