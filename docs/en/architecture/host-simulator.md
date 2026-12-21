# Linux host simulator architecture

**English** · [中文](../../zh-CN/architecture/host-simulator.md)

This guide explains how `Application/host-debug` builds and runs the glasses UI, companion, Linux services and integration tests. For everyday commands see [host development](../../../Application/host-debug/README.md). For deployment roles see [V821 runtime modes](runtime-modes.md). For application messages see [phone protocol v2](../../../Application/lvgl-home/README.md#phone-protocol-v2).

All three interfaces start in English. The glasses save the pairing or Settings selection in `data/.ui-language`. The debug header uses `v821-debug.language`. The companion uses `v821-companion.language` during pairing or under Me. The browser stores both web choices per origin. Each setting is independent.

## Contents

- [1. Purpose and scope](#1-purpose-and-scope)
- [2. System structure](#2-system-structure)
  - [Tracing the browser to C](#tracing-the-browser-to-c)
- [3. Shared source and platform integration](#3-shared-source-and-platform-integration)
- [4. Build and process lifecycle](#4-build-and-process-lifecycle)
- [5. Threads and tasks](#5-threads-and-tasks)
- [6. Display and input](#6-display-and-input)
- [7. Communication interfaces](#7-communication-interfaces)
- [8. Pairing and connection states](#8-pairing-and-connection-states)
- [9. Files and transfers](#9-files-and-transfers)
- [10. Messages and external services](#10-messages-and-external-services)
- [11. Storage and isolation](#11-storage-and-isolation)
- [12. Configuration and runtime options](#12-configuration-and-runtime-options)
- [13. Test design](#13-test-design)
- [14. Extensions and device integration](#14-extensions-and-device-integration)
- [15. Troubleshooting](#15-troubleshooting)
- [16. Source index](#16-source-index)

## 1. Purpose and scope

The simulator compiles LVGL natively on a development machine. A software framebuffer and browser input replace the physical display and controls. The H5 companion reaches the running C services through a local HTTP bridge. CPU emulation, the board Linux image, E907, JL, MPP and peripheral registers are outside this environment.

### 1.1 Projects

| Project | Host role |
| --- | --- |
| `lvgl-home` | Shared always-on UI, application services and phone protocol compiled into `aiglass-host` |
| `host-debug` | Entry point, software display, bridge, debug page and tests |
| `mobile-app` | uni-app companion running as H5 against the C service |
| `mpp-media` | API headers used with a host implementation reporting unsupported operations |
| `aiglass-apps` | Separate controlled programs and AGLink, excluded from the host |

Device firmware selects a [runtime mode](runtime-modes.md) separately. Host file requests go to `aiglass_phone.c`, independently of the controlled download program.

### 1.2 Capabilities

| Feature | What runs | Limits |
| --- | --- | --- |
| Pages, fonts, navigation and games | Actual LVGL rendering and events | No physical screen, touch or power measurements |
| Pairing and revocation | Shared C credential checks | Network provisioning and Bluetooth discovery are separate |
| Files, notes and messages | Real runtime files and service queues | Host storage characteristics |
| Upload, download and export | Actual bytes between browser and host | HTTP and Unix sockets |
| Text AI, translation, reader and downloads | Configured HTTP(S) services | Availability and quality depend on the external service |
| Photo, audio, video, speech input and backlight | Disabled controls and unsupported backend | No synthetic capture files |
| Store and preferences | Local catalog, favorites and themes | No app installation, accounts or cloud sync |

Battery is unknown. The address comes from host interfaces and conveys no provisioning, discovery or Internet reachability result.

## 2. System structure

```mermaid
flowchart TB
    subgraph Browser
        Phone[uni-app H5]
        Debug[Debug page]
        Storage[Local state and IndexedDB]
        Phone <--> Storage
    end
    subgraph Host[Linux development host]
        Supervisor[host.py supervisor]
        Bridge[bridge.py HTTP bridge]
        subgraph Native[aiglass-host native process]
            UI[LVGL main thread and shared UI]
            PhoneService[Phone protocol thread]
            Worker[Service worker]
            State[State and result queue]
            Flush[LVGL flush callback]
            Media[Host media substitute]
        end
        Data[Runtime data]
        Frame[frame.ppm]
    end
    External[Configured HTTP services]
    Supervisor --> Bridge
    Supervisor --> Native
    Phone -->|RPC| Bridge
    Debug -->|Frames and UI control| Bridge
    Bridge -->|data/bridge.sock| PhoneService
    Bridge -->|ui.sock| UI
    PhoneService <--> Data
    PhoneService --> State
    UI -->|Submit job| Worker
    Worker <--> Data
    Worker --> State
    State -->|Read status and poll results| UI
    Worker --> Media
    Worker --> External
    UI --> Flush
    Flush --> Frame
    Frame -->|Encode PNG| Bridge
```

| Path | HTTP endpoint | Native endpoint | Callers |
| --- | --- | --- | --- |
| Application | `/api/host/rpc` | `data/bridge.sock` → `aiglass_phone.c` | Companion and application tests |
| UI debug | `/api/host/ui` | `ui.sock` → `main.c` | Debug page and UI tests |

The application interface authenticates operations, manages files and delivers messages. The debugging interface drives clicks, keys, editing and inspection. Pairing and file access always belong on the application path.

`bridge.py` forwards JSON to fixed sockets, converts PPM to PNG and serves H5 files. The native service owns pairing, files and results. A remote user needs only a forwarded HTTP port. Image encoding and polling add delay, so use this setup for layout, protocol and functional testing.

### Tracing the browser to C

1. [host.py](../../../Application/host-debug/host.py) builds the native binary and H5. Its `run` command starts `aiglass-host` in the runtime directory, waits for `ui.sock` and `data/bridge.sock`, then starts `bridge.py`. The parent supervises both children and cleans up on signals or child exit.
2. A click on the glasses image in `/debug/` reaches [web/app.js](../../../Application/host-debug/web/app.js). It converts CSS coordinates to LVGL pixels and posts `tap` to `/api/host/ui`. The [bridge](../../../Application/host-debug/bridge.py) checks the operation in `do_POST` and calls `unix_request` on `ui.sock`.
3. The [main.c](../../../Application/host-debug/main.c) loop calls `handle_client → control`, records pointer position and press state and releases after about 90 ms. During `lv_timer_handler`, LVGL samples `pointer_read` and dispatches events. Button `on_action` enters the [shared UI](lvgl-home.md).
4. After redraw, `save_frame` publishes `frame.ppm`. A separate `/api/host/frame.png` request invokes `frame_png` in Python. A successful tap can arrive while the browser still shows the previous frame.

For a phone message, `do_POST` selects `data/bridge.sock` and C enters `ag_phone_thread`. Events reach the UI through the service queue. Break at `control` for simulated input and [dispatch](../../../Application/lvgl-home/aiglass_phone.c) for [phone requests](phone-communication.md).

## 3. Shared source and platform integration

### 3.1 Native target

[CMakeLists.txt](../../../Application/host-debug/CMakeLists.txt) compiles these sources and links LVGL, host libcurl, POSIX threads and the math library.

| Group | Files | Responsibility |
| --- | --- | --- |
| Shared UI | `aiglass_home.c`, `aiglass_game.c` and font | Pages, events and status |
| Services | `aiglass_services.c`, `aiglass_pairing.c` | Tasks, state, files and binding |
| Protocols | `aiglass_phone.c`, `aiglass_http.c`, cJSON | Phone, HTTP and JSON |
| Media adapter | `aiglass_media.c` | Translate jobs into `vm_media` calls |
| Host entry | `host-debug/main.c` | Process, display, input and debug socket |
| Host media | `host-debug/media_unavailable.c` | Implement `vm_media.h` with unsupported results |

The C sources share UI and business logic without `AIGLASS_HOST` branches. Debug JavaScript displays frames and forwards input. The target uses the device lock header but excludes controlled media programs, libaglink and `mpp-media/vm_media.c`.

### 3.2 Three platform differences

| Integration point | Host | Device |
| --- | --- | --- |
| Display and input | Software display, pointer and injected keys | Actual LVGL drivers |
| Service configuration | Explicit `hardware_access=false` | Defaults to true, configurable |
| Media linkage | `media_unavailable.c` | V821 MPP implementation |

The host clears `input_device` to avoid evdev, and disables hardware, backlight, battery and the device mode lock. Buttons reflect status. The service also checks access. Host `vm_media_open()` sets `errno=ENOTSUP` and returns null. Capture and recording return `-ENOTSUP`. MPP requires matching linkage, access policy, locks and node configuration together.

### 3.3 Capability fields

`hardware_available` reflects configured access permission. It does not probe each camera or microphone. Phone `capabilities.media_control=false` and `wifi_provisioning=false` describe missing protocol operations. The companion uses runtime and capability fields to display functions and reports errors or offline status on failures.

## 4. Build and process lifecycle

### 4.1 Build

1. `host.py prepare` reads [dependencies.json](../../../Application/host-debug/dependencies.json), downloads pinned LVGL 8.3.11 sources and curl 8.10.1 headers, verifies SHA-256 and unpacks into `.host-debug/deps`.
2. `build` prepares dependencies and runs CMake in `.host-debug/build`.
3. H5 uses the npm lockfile and runs `npm ci` when the installed dependency marker is absent, followed by `build:h5`. Reinstall explicitly after changing the lockfile.
4. `run` launches existing artifacts. Rebuild and restart after changing C sources.

The host supplies the curl runtime, with older option compatibility in the HTTP implementation. Install Node.js and test browsers separately. CMake enables C11 and `-Wall -Wextra -Werror` for application code. `build --sanitize` produces ASan/UBSan binaries in `.host-debug/build-asan`. Ordinary `run` always uses `.host-debug/build/aiglass-host`. Select the sanitizer path explicitly for tests.

### 4.2 Startup

```mermaid
sequenceDiagram
    participant S as host.py
    participant N as aiglass-host
    participant B as bridge.py
    participant P as Browser
    S->>S: Create and validate runtime
    S->>N: Launch with runtime as working directory
    N->>N: Acquire host.lock and clear stale sockets
    N->>N: Create service, restore binding and start threads
    N->>N: Create ui.sock and initialize LVGL
    S->>S: Wait for both sockets
    S->>B: Launch HTTP bridge
    P->>B: Fetch H5, debug page and frames
    B->>N: hello or inspect
    N-->>B: Current service or UI state
    B-->>P: JSON or PNG
```

The native process uses `./data`, `umask(0077)` and `flock(LOCK_EX | LOCK_NB)` on `host.lock`. Only the lock holder removes stale `ui.sock` and `data/bridge.sock`. This prevents interference with an active instance.

The supervisor waits up to about five seconds for both sockets. Tests separately check the health route and first frame because socket creation can precede readiness.

### 4.3 Exit and restart

When one child exits, the supervisor stops the other and reports failure. There is no automatic restart or native hot reload. On `SIGINT` or `SIGTERM` it requests shutdown, waits and force-stops only after timeout. Normal native cleanup removes LVGL objects and drivers, closes threads and sockets and frees display buffers and locks. Data, binding and the final frame persist.

The host passes its service through `aiglass_home_config_t.services` and calls `ag_services_close()` after destroying the UI. This ownership order prevents double release. A remaining `host.lock` file is normal. The kernel lock determines ownership. Stop an active process before reusing its runtime.

## 5. Threads and tasks

### 5.1 Native threads

| Thread | Responsibility | Interaction |
| --- | --- | --- |
| Main | LVGL ticks, rendering, input, `ui.sock` and result consumption | Submits jobs and reads locked state |
| Worker | HTTP, UI file requests, media and status refresh | Consumes jobs and publishes results |
| Phone | Unix clients, authentication, parsing and phone file operations | Updates locked state and publishes events |

Phone `list/put/get/note/rename/delete` run directly on the protocol thread. A successful reply can precede a list refresh. Only the main thread calls LVGL object APIs.

### 5.2 Queues and backpressure

| Object | Capacity or timing | Behavior |
| --- | --- | --- |
| Job queue | 8 entries | `ag_services_submit()` returns an ID or 0 with `errno` when full or stopping |
| Result queue | 16 entries | UI consumption releases space |
| Numbered result | `ag_publish()`, `id != 0` | Waits for space or shutdown |
| Unsolicited state or file event | `ag_publish()`, `id == 0` | Can drop on overflow to avoid blocking |
| Phone text | `enqueue_message()` | Immediately returns `-EAGAIN` on overflow |
| UI service timer | 50 ms | Consumes up to four results and handles state changes |
| Worker status | About one second | Long jobs can delay sampling |

The worker serializes HTTP and other tasks. Cancellation is cooperative. Neither a timeout nor cancellation reverses completed writes. Mutexes and condition variables coordinate state and queues. Stop and cancellation flags are atomic. IDs correlate jobs and results. Requery directories after congestion because event delivery is best effort.

### 5.3 Bridge concurrency

Python `ThreadingHTTPServer` handles concurrent requests. Each RPC opens one Unix connection for one request and reply. Credentials identify the session across connections. `UI_LOCK` serializes debug control only. Application RPCs share four client slots on a single native protocol thread. Concurrent browsers can exhaust slots or increase latency.

The LVGL thread handles `ui.sock` synchronously with 100 ms send and receive timeouts after accept. Slow or incomplete requests can block rendering. Reserve this endpoint for debugging.

## 6. Display and input

### 6.1 Software rendering

The default is 640 × 480 landscape with width 640–1024 and height 480–1024. The browser preserves actual frame proportions. Browser zoom leaves the LVGL layout unchanged.

1. LVGL renders with `LV_COLOR_DEPTH=32` and a 40-row draw buffer.
2. `flush()` copies changed pixels into the full RGB framebuffer and calls `lv_disp_flush_ready()`.
3. Once 100 ms have elapsed since the last save, a dirty frame goes to `frame.ppm.part`.
4. `rename()` publishes `frame.ppm` atomically.
5. For each `/api/host/frame.png` request, Python reads PPM and encodes PNG with its standard library.
6. The debug image requests the next frame about 200 ms after completion.

At 640 × 480 the RGB buffer occupies 921,600 bytes and the LVGL draw buffer 102,400 bytes. Budget separately for objects, fonts, HTTP, PNG encoding and browser memory. Frame publication, encoding and transport affect latency. Browser frame rate cannot predict physical display or MPP performance. The frame is an observation aid without power-loss durability requirements.

### 6.2 Input

| Operation | Native handling | Use |
| --- | --- | --- |
| `tap` | Map CSS coordinates to LVGL, release after about 90 ms | Actual hit areas |
| `key` | Route Enter, Escape, Tab and arrows through the shared key API | Navigation |
| `click` | Locate a button by label and send `LV_EVENT_CLICKED` | Stable test targeting |
| `edit` | Fill an existing `lv_textarea` | Text including Chinese |
| `open` | Invoke shared page navigation | Layout inspection |

A tap represents one click without dragging or multitouch. Label clicks respect disabled state but bypass hit testing and focus movement. Open an editor before `edit` and confirm or send through LVGL afterwards.

### 6.3 Frame consistency

The debug page polls `inspect` about every 500 ms separately from frame requests. The next UI timer may still need to rebuild a selected page. Wait for target labels or controls before further actions and a new frame before screenshots. Use `last_message` for full text when the layout truncates labels.

## 7. Communication interfaces

### 7.1 HTTP routes

| Route | Behavior |
| --- | --- |
| `GET /` | Built phone H5 |
| `GET /debug/` | LVGL preview with embedded companion |
| `GET /api/host/health` | Real `hello` on the application socket |
| `GET /api/host/frame.png` | Most recent native LVGL frame as PNG |
| `POST /api/host/rpc` | Allowlisted application operation |
| `POST /api/host/ui` | Allowlisted debug operation |

POST requires a JSON object and both headers shown in this discovery request.

```http
POST /api/host/rpc HTTP/1.1
Host: localhost:8787
Content-Type: application/json
X-Aiglass-Host: 1
Content-Length: 14

{"op":"hello"}
```

The HTTP body must be nonempty and under 16,384 bytes. Encoded socket lines must fit the line limit too. The bridge accepts no arbitrary socket paths or shell commands. Resolved static files must stay within their resource root.

### 7.2 Application protocol

| Operations | Purpose |
| --- | --- |
| `hello`, `pair` | Discover and exchange the code for a credential |
| `unpair`, `ping`, `status` | Revoke, keep alive and inspect |
| `notify`, `input`, `navigation` | Notification, AI or translation draft and route data |
| `list`, `put`, `get`, `abort_put` | Directory, upload, download and temporary cleanup |
| `note`, `rename`, `delete` | Create a note, rename and delete |

Each message is newline-terminated UTF-8 JSON. A string or numeric `id` is echoed. Every operation except `hello` and `pair` requires `credential`. See [phone protocol v2](../../../Application/lvgl-home/README.md#phone-protocol-v2).

Check HTTP status and `ok`. HTTP 200 with `ok:false` carries negative errno, including `-EACCES` for credentials, `-EEXIST` for name conflicts and `-EAGAIN` for saturation. HTTP 403, 400 and 413 report origin, format or size failures. Unavailable sockets, disconnects and timeouts typically map to 503.

### 7.3 Debug protocol

| `op` | Arguments | Meaning |
| --- | --- | --- |
| `inspect` | None | Read page, labels, pairing and last message |
| `open` | `page` | Enum 0–15 from `aiglass_home.h` |
| `key` | `key` | Enter, Escape, Tab or four Arrow keys |
| `tap` | `x`, `y` | Coordinates within LVGL bounds |
| `click` | `text` | Exact button label, topmost first |
| `edit` | `text` | Current editor contents under 2,048 bytes |

Debug replies include `ok`, `code`, `width`, `height`, `page`, `paired`, `labels`, `last_message` and `message_sequence`, with `error` on failure. This interface is separate from phone v2.

### 7.4 Access and timeouts

The bridge listens on `127.0.0.1` and accepts local Host names. When Origin is present, its hostname must match Host. Scheme and port are outside that check. CORS is disabled.

The application socket uses `0600` and `SO_PEERCRED` for same-UID checks. The debug socket relies on process umask without pairing authentication. Debug users can read codes and unpair. Keep this trusted development interface private and use SSH port forwarding remotely.

| Layer | Timeout |
| --- | --- |
| Companion HTTP | 8 seconds |
| Debug state, controls and frames | 5 seconds |
| Bridge HTTP body read | 5 seconds |
| Bridge Unix socket | 3 seconds |
| C phone response send | About 2 seconds |
| Idle C phone socket | 30 seconds |

A timeout leaves the result uncertain. The final file may already exist after a lost response. Check directories and task state before recovery.

## 8. Pairing and connection states

### 8.1 Identity and persistence

[aiglass_pairing.c](../../../Application/lvgl-home/aiglass_pairing.c) uses system randomness.

| Value | Format | Location and lifetime |
| --- | --- | --- |
| `device_id` | 16 bytes, 32 hex characters | Binding file, stable per runtime |
| Pairing code | Six decimal digits | Memory and LVGL display only |
| `credential` | 32 bytes, 64 hex characters | Binding file and paired browser |

The service writes `data/.phone-binding.json` with mode `0600` through a temporary file, `fsync`, atomic replacement and directory sync. It checks file type, owner, permissions and fields during load. Invalid data stops service initialization and preserves the original file.

### 8.2 Pairing sequence

```mermaid
sequenceDiagram
    participant U as User
    participant P as H5
    participant C as Shared C service
    participant L as LVGL
    C->>C: Load binding or generate code
    L->>C: Read pairing state
    C-->>L: Device ID and local code
    P->>C: hello via HTTP bridge
    C-->>P: version, device_id, paired, capabilities
    U->>P: Type the six digits from LVGL
    P->>C: pair(code)
    C->>C: Check and persist credential
    C-->>P: credential
    P->>P: Store ID and credential
    P->>C: status and list with credential
    C-->>P: Service state and files
    L->>C: Next status read
    C-->>L: Paired
    L->>L: Open menu
```

Find device contacts the single service behind the current HTTP bridge without LAN scanning, BLE, mDNS or provisioning. Each runtime allows one binding, and multiple sockets may use the same credential. Another pairing returns `-EALREADY`.

An unbound restart generates a new code. There is no timed rotation. Five consecutive wrong attempts trigger a 30-second limit returning `-EAGAIN`. The pairing page can refresh a code or confirm unpairing. Users can enter local LVGL apps without granting phone access.

### 8.3 Presence, disconnect and unpair

| Change | Service | Companion |
| --- | --- | --- |
| Browser refresh or native restart | Restore binding from disk on startup | Restore credential and reconnect |
| Temporary outage | Keep binding | Show offline, keep polling if enabled |
| Manual disconnect | Keep binding, activity expires | Stop polling and pause tasks |
| Unpair | Clear credential and message, issue a fresh code | Clear connection, cancel unfinished tasks and return to pairing |
| Credential rejected | Deny the operation | Discard invalid credential and return to pairing |

Successful authenticated activity within 15 seconds indicates presence. H5 refreshes about every three seconds when enabled. Sockets can close after each request while the binding persists. The adapter discards stale status replies by session number and checks the initiating credential before clearing a rejected binding.

Browser storage is per origin. `localhost:8787`, `127.0.0.1:8787` and `localhost:5173` keep separate credentials. After changing origin, browser or clearing site data, unpair on LVGL if necessary. Published files and notes survive.

## 9. Files and transfers

### 9.1 Storage

The host uses flat `inbox`, `notes` and `media` directories. Names cannot start with a dot or contain separators or newlines. File operations check for regular files and restrict symlinks.

`host-device.js` keeps task and file metadata. `blob-store.js` persists bytes in IndexedDB. Imported files stay in the browser until explicitly uploaded. Completed downloads can be exported.

| Limit | Value |
| --- | --- |
| File | 32 MiB |
| Name | 120 UTF-8 bytes |
| Raw chunk | 4,096 bytes |
| Encoding | JSON `data_hex` at twice the raw byte length |
| Listing | 32 entries per directory, no pagination |
| Text, note or editor | 2,047 UTF-8 bytes |
| Navigation | 255 UTF-8 bytes |

Count bytes rather than characters for multibyte input.

### 9.2 Uploads

1. Read a Blob chunk and send `put(name, offset, data_hex, final)`.
2. Write `inbox/.incoming-<name>.part`. Offset zero creates or truncates the temporary file. Later offsets must equal its current length.
3. Check the acknowledged next offset before updating progress and sending the next chunk.
4. On the final chunk sync the file, create the final name with `linkat()`, remove the temporary name and sync the directory. Existing names cause a conflict.
5. Publish a UI change event and refresh the companion listing.

Temporary files stay hidden. Progress counts acknowledged bytes without a content digest. `abort_put` removes the partial upload. Pausing preserves it.

### 9.3 Downloads

`get(path, offset)` returns up to 4,096 bytes as hex with next offset and `final`. IndexedDB keys received chunks by task and offset. Once the final length matches, H5 combines the Blob and publishes it. Export uses browser downloads.

The service reopens each path per request without snapshots or versions. Keep the source stable because offset and length checks cannot detect same-length replacement.

### 9.4 Recovery and concurrency

| Action | Result |
| --- | --- |
| Resume a pause | Reuse acknowledged offsets and chunks |
| Refresh | Restore running and queued tasks as paused |
| Retry a failure | Clear intermediate state and restart at zero |
| Cancel | Stop subsequent chunks and clean reachable partial uploads or downloaded chunks |
| Disconnect | Pause tasks. Already sent chunks may complete |

One adapter serializes transfers. Browser windows lack a shared task lock. The host keys uploads by name without an independent upload ID. Avoid concurrent same-name uploads. Cancellation can race final publication. Once published, the file remains. Metadata, IndexedDB and host files do not share a transaction. Query actual state when recovering.

### 9.5 Notes and file changes

Phone `note` creates only. LVGL writes through the same service and can replace an existing note, defaulting to `notes/note.txt`. The phone reads that directory. Rename forbids replacement. Rename and delete publish asynchronous refresh events.

## 10. Messages and external services

### 10.1 Notifications

```text
Phone notify / input
  → HTTP bridge
  → aiglass_phone.c checks credential and content
  → enqueue event, update last_message and message_sequence
  → LVGL timer consumes event
  → Phone page, footer or AI/translation draft

Debug inspect
  → read the same last_message
  → display full text below the frame
```

Success acknowledges enqueueing. The debug text may update before the frame. It uses `textContent`, preserves line breaks and scrolls long messages. The LVGL footer has limited space. Both use the same in-memory message and sequence, which reset on restart.

### 10.2 Drafts and HTTP

`input` targets `chat` or `translate`. Only confirmation in LVGL submits an HTTP job. Configure real services according to [HTTP services](../../../Application/lvgl-home/README.md#http-services). The AI address defaults to empty. Configuring ASR leaves host microphone access disabled.

Local test fixtures supply marked, fixed responses for request, parsing and UI assertions. They run only during tests and give no indication of model quality.

## 11. Storage and isolation

```text
Application/host-debug/             Tracked host sources and documentation
Application/mobile-app/
  node_modules/                    H5 dependencies
  dist/build/h5/                   Static files served by the bridge
.host-debug/
  deps/                            Pinned sources and headers
  tools/                           Node.js and test browser
  cache/                           Downloads and npm
  tmp/                             Build and test temporary files
  build/                           Normal native build
  build-asan/                      Sanitizer build
  runtime/                         Default development instance
    host.lock                      Native instance lock
    ui.sock                        Debug controls
    frame.ppm                      Latest complete frame
    data/
      bridge.sock                  Shared phone protocol
      .phone-binding.json          Identity and credential
      .ui-language                 Glasses language preference
      inbox/                       Phone uploads and HTTP downloads
      notes/                       Notes and application data
      media/                       Media directory, no host captures
  test-*/                          Native test data
  browser-*/                       Browser test data
  logs/                            Build, service and supervisor logs
  reports/                         Test logs, screenshots and failure traces
```

Git ignores workspace builds, dependencies and test data. The service user must own the data root and application subdirectories without write privileges for others.

Browser `v821-companion.host.v1` stores binding, settings, tasks and file metadata. `v821-companion-files` IndexedDB stores Blobs. Clearing site data leaves host files intact.

Separate runtimes isolate identities, files and sockets. Separate ports isolate HTTP endpoints. Instances share source, built H5 and default `lvgl.log` and `bridge.log`. Same-origin windows share storage with independent in-memory state and no transfer coordination.

## 12. Configuration and runtime options

### 12.1 Startup options

Run from the repository root after [environment setup](../../../Application/host-debug/README.md#start-and-preview-remotely).

```bash
python3 Application/host-debug/host.py prepare
python3 Application/host-debug/host.py build
python3 Application/host-debug/host.py run --width 640 --height 480 --port 8787 --runtime runtime
```

| Argument | Default | Constraints |
| --- | --- | --- |
| `--width` | `640` | 640–1024 |
| `--height` | `480` | 480–1024 |
| `--port` | `8787` | Local HTTP port, distinct per instance |
| `--runtime` | `runtime` | Must resolve under `.host-debug` |
| `--sanitize` | Off | Affects build only. Run still targets the normal binary |

For a separate instance use the following command.

```bash
python3 Application/host-debug/host.py run --runtime another-run --port 8789
```

### 12.2 Service overrides

After `ag_services_config_init()` the host overrides these values even if environment variables are set.

| Field | Host value | Purpose |
| --- | --- | --- |
| `hardware_access` | `false` | Disable hardware |
| `data_dir` | `./data` | Isolate each runtime |
| `socket_path` | Empty, resolved to `data/bridge.sock` | Fixed bridge entry |
| `phone_port` | `0` | Disable optional phone TCP |
| `backlight` | Empty | Disable backlight |
| UI `input_device` | Empty | Disable evdev |

HTTP endpoints, models and credentials retain shared settings including `AIGLASS_CHAT_URL`, `AIGLASS_MODEL` and `AIGLASS_API_KEY`. See [LVGL configuration](../../../Application/lvgl-home/README.md).

### 12.3 Remote preview and H5 development

Forward the bridge port, normally 8787, through VS Code Remote SSH. Use `/debug/` for both interfaces or `/` for H5. Browser credentials live locally while the file service runs in the remote workspace.

For phone-only edits, Vite `npm run dev:h5` on port 5173 and `npm run preview` on 4173 proxy `/api/host` to `127.0.0.1:8787`. Adjust the proxy for other host ports. Each origin has separate pairing state. Regular bridge use needs no Vite dev server.

## 13. Test design

Tests run in isolated directories with separate identities and files. The browser suite defaults to port 8788.

| Layer | Entry point | Scope |
| --- | --- | --- |
| Static | `lvgl-home/tools/check_static.py` | C syntax and warnings against real headers |
| Native | `tests/test_native.py` | Processes, sockets, files, pairing and language persistence, UI and HTTP |
| Browser | `tests/host.spec.js` | Actual pages, independent languages, pairing, task recovery, message layout and file round trips |
| Sanitizers | ASan/UBSan build | Shared code, LVGL memory errors and shutdown |

Rebuild after source changes. The test entry point uses existing binaries.

```bash
python3 Application/host-debug/tests/run.py --suite native
python3 Application/host-debug/tests/run.py --suite browser --port 8788
```

See [browser installation](../../../Application/host-debug/README.md#tests). To select a sanitizer binary explicitly, run the following commands.

```bash
python3 Application/host-debug/host.py build --sanitize
AIGLASS_TEST_BINARY="$PWD/.host-debug/build-asan/aiglass-host" \
  python3 Application/host-debug/tests/test_native.py
```

Browser tests set up LVGL through debug controls and use authenticated RPCs for phone work. File tests compare bytes. Fault tests inject transfer errors to check pause, retry and recovery. Wait for the required UI state and frames independently.

## 14. Extensions and device integration

### 14.1 Shared features

1. Classify the change as local UI, asynchronous work or phone protocol. Keep shared behavior in `lvgl-home` and platform adaptation in the host.
2. Submit slow work from LVGL callbacks and return through status or results.
3. For new phone operations update C dispatch, bridge `RPC_OPS`, the phone adapter and documentation.
4. Define credential requirements, input limits, errors and capabilities. Disable unsupported hardware in the UI and reject it in the service.
5. Add native or browser tests with isolated data and real file contents.

Keep authenticated business operations off `/api/host/ui`. Maintain application rules in C. Review both UI and phone callers after changing existing behavior.

### 14.2 New pages and input

Update `aiglass_home.h`, UI creation, the debug page list and tests together. For drag input extend the pointer state and event protocol. Test screenshots and coordinate hits because label clicks can miss occlusion or displaced hit areas.

### 14.3 V821 integration

- Supply display, input, tick and main loop from the device LVGL host and create `aiglass_home`.
- Configure storage, input devices, hardware access, media parameters and ownership for the selected role.
- Link V821 MPP and coordinate SYS lifetime with the display host.

Keep PPM export, `ui.sock` and the Python debug UI in the development environment. Device H5 needs actual connectivity and a suitable gateway. Browser clients cannot use Unix sockets or raw TCP in place of an HTTP endpoint. Match `lv_conf.h` to device display, memory and drivers and use the target BSP's headers, libraries and linker flags.

## 15. Troubleshooting

| Symptom | What to check |
| --- | --- |
| Phone page returns 404 | Build H5 and check `dist/build/h5` |
| Static page loads but service is offline | Request `/api/host/health`, check native process and `data/bridge.sock` |
| Image remains after exit | Last frame persists. Check health and `inspect` |
| First frame missing | Wait for publication and check `lvgl.log`. Sockets can appear first |
| Already paired | Check origin and runtime and unpair the old browser in LVGL |
| Correct code temporarily rejected | Check the 30-second limit and current instance |
| `host already running` | Stop the active instance or use another runtime. Leave the lock file in place |
| Name conflict | Choose a fresh name or explicitly handle the existing file |
| Transfer offset error | Check task state, partial file, source changes and other windows. Retry from zero |
| New page ID with old image | Wait for UI timer, frame publication and browser polling |
| Unsupported camera or audio | Host media returns `ENOTSUP`. Check runtime, capabilities and linkage |
| C changes missing | Rebuild and restart the correct instance |
| Custom runtime socket fails | Check complete Unix `sun_path` length |

See `.host-debug/logs/lvgl.log` and `bridge.log` for runtime issues, `configure.log`, `build.log` and `mobile-build.log` for builds, and `.host-debug/reports` for tests. Bridge logs omit request bodies, file contents and repetitive frame polling. Keep credentials out of logs and screenshots.

## 16. Source index

| File | Main functions or responsibility |
| --- | --- |
| [host.py](../../../Application/host-debug/host.py) | `environment`, `prepare`, `build` and `run` |
| [CMakeLists.txt](../../../Application/host-debug/CMakeLists.txt) | Shared sources, libraries and sanitizers |
| [lv_conf.h](../../../Application/host-debug/lv_conf.h) | Color, memory and widgets |
| [main.c](../../../Application/host-debug/main.c) | `flush`, `pointer_read`, `control`, `handle_client` and main loop |
| [media_unavailable.c](../../../Application/host-debug/media_unavailable.c) | Host `vm_media` implementation |
| [bridge.py](../../../Application/host-debug/bridge.py) | `unix_request`, `frame_png`, routes and allowlists |
| [web/app.js](../../../Application/host-debug/web/app.js) | Coordinates, input, polling, language and full messages |
| [web/style.css](../../../Application/host-debug/web/style.css) | Layout, aspect ratio and messages |
| [aiglass_home.c](../../../Application/lvgl-home/aiglass_home.c) | Pages, events and result consumption |
| [aiglass_services.c](../../../Application/lvgl-home/aiglass_services.c) | Lifecycle, tasks, state and file primitives |
| [aiglass_pairing.c](../../../Application/lvgl-home/aiglass_pairing.c) | Identity, credentials, persistence and revocation |
| [aiglass_phone.c](../../../Application/lvgl-home/aiglass_phone.c) | Line JSON, authentication, dispatch and chunks |
| [aiglass_http.c](../../../Application/lvgl-home/aiglass_http.c) | AI, translation, reader and downloads |
| [aiglass_media.c](../../../Application/lvgl-home/aiglass_media.c) | Service to `vm_media` mapping |
| [device.js](../../../Application/mobile-app/src/services/device.js) | Shared device, reactive state and routes |
| [host-device.js](../../../Application/mobile-app/src/services/host-device.js) | RPC, pairing, polling and transfers |
| [blob-store.js](../../../Application/mobile-app/src/services/blob-store.js) | Browser persistence and export |
| [tests/run.py](../../../Application/host-debug/tests/run.py) | Suite entry point and browser process management |
| [tests/test_native.py](../../../Application/host-debug/tests/test_native.py) | Native and protocol tests |
| [tests/host.spec.js](../../../Application/host-debug/tests/host.spec.js) | Playwright companion and LVGL integration |
