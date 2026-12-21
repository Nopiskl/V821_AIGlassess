# Linux host development

**English** · [中文](README_CN.md)

Build and run `lvgl-home` on Linux and operate LVGL and the uni-app companion together in a browser. File operations read and write the host runtime directory. Messages reach the LVGL service and UI. This works headlessly without a desktop, SDL, V821 BSP or cross-toolchain. Camera, microphone, backlight and JL are outside the host path.

See [simulator architecture](../../docs/en/architecture/host-simulator.md) for code sharing, processes, threads, display, input, pairing, transfers, tests and device integration.

All three interfaces start in English and save their preferences independently. Use **中文** at the top right of the debug page, **Language / 中文** in pairing or Settings on the glasses, or the phone pairing page or **Me → Language**.

## Start and preview remotely

From the repository root, use Python 3.10+, CMake, a C11 compiler, POSIX threads, the libcurl runtime and Node.js 20+. Tools come from `PATH`. A workspace Node.js install can live under `.host-debug/tools/node`.

```bash
export PATH="$PWD/.host-debug/tools/node/bin:$PATH"
export TMPDIR="$PWD/.host-debug/tmp"
export PYTHONDONTWRITEBYTECODE=1
mkdir -p "$TMPDIR"
python3 Application/host-debug/host.py build
python3 Application/host-debug/host.py run
```

`build` downloads and verifies pinned LVGL sources and curl headers, builds the native executable and H5, and runs `npm ci` if `node_modules` is missing. Dependencies stay in the workspace under their original licenses. See [dependencies.json](dependencies.json) for URLs and SHA-256 values. The build uses curl 8.10.1 headers with the host runtime and compatibility paths for older HTTP options.

Forward **8787** in the VS Code Remote SSH Ports panel. Use the assigned local port if it differs.

- `http://localhost:8787/debug/` displays live LVGL on the left and the companion on the right.
- `http://localhost:8787/` opens the companion alone.

Only one forwarded port is needed. Keep the remote listener on `127.0.0.1`.

The default display is **640 × 480 landscape**. On first launch, check the ID on the glasses, choose **Find device** on the phone and enter the six-digit code. Both ends retain the binding for automatic reconnect. Before switching browsers, unpair from **Phone → Pair device** in LVGL. Pairing grants application access. Network setup is separate. An unreachable service appears offline.

Phone messages appear in the LVGL footer and in full below the preview. Click the image, select a page, or use arrows, Enter, Escape and Tab. Open the editor in LVGL, insert text through the helper, then finish editing inside LVGL.

`Ctrl+C` closes the bridge and native process while retaining data. Override the size or port as needed.

```bash
python3 Application/host-debug/host.py run --width 640 --height 480 --port 8787
```

Allowed widths are 640–1024 and heights 480–1024. Each runtime supports one native instance. The default is `.host-debug/runtime`. Use `--runtime another-run --port 8789` for an independent instance under `.host-debug`. During phone development `npm run dev:h5` proxies `/api/host` to 8787.

## Integration

```text
uni-app H5
  └─ HTTP /api/host/rpc
       └─ bridge.py
            └─ runtime/data/bridge.sock
                 └─ aiglass_phone.c → files / LVGL message queue

Debug page
  ├─ /api/host/frame.png ← native LVGL flush output
  └─ /api/host/ui → runtime/ui.sock → input and events on the LVGL main thread
```

The native program compiles `aiglass_home.c`, games, services, pairing, phone protocol, HTTP, font and cJSON with LVGL 8.3.11 software drawing and pointer input. The browser displays framebuffer output. `ui.sock` is private to host debugging.

Shared source stays free of host-specific compilation branches. These three points handle platform differences.

| Area | Linux host | V821 device |
| --- | --- | --- |
| Display and input | Software framebuffer, browser pointer and keys | LVGL host drivers |
| Configuration | `hardware_access=false` | Defaults to `true` |
| Media linkage | [media_unavailable.c](media_unavailable.c) returns `ENOTSUP` | `mpp-media/vm_media.c` uses V821 MPP |

The UI disables hardware buttons based on capabilities. The service also rejects hardware operations. The host skips evdev, the device role lock, sysfs backlight and battery, JL firmware and standalone vendor applications.

## Features and limits

| Feature | Host behavior |
| --- | --- |
| Connection | First pairing, persistent binding, revocation and reconnect. Refresh every three seconds. Unknown battery shows `--` |
| Files | List `inbox`, `notes` and `media`, preview text and images, rename or delete actual host files |
| Transfers | 4,096-byte chunks between IndexedDB and host. Pause, resume, cancel, retry and recover after refresh |
| Publication | Atomic uploads without replacement. Phone files appear after complete download. Retry from zero or resume a pause at the acknowledged offset |
| Notes | Phone creates `notes/phone-*.txt`. LVGL saves `notes/note.txt`. The phone can read, download and export |
| Notifications | Phone page, persistent footer and full text below the frame |
| Chat or translation drafts | Open the matching page. Confirm Send on LVGL to call the configured HTTP service |
| Navigation | Update route text. H5 sends zero speed and distance without positioning or planning |
| Web reader and downloads | Extract HTTP(S) text or download into inbox. No script execution or installation |
| Games and Focus | Local LVGL features with focus progress in notes. The phone store has no LVGL installer |
| Preferences | Phone theme, nickname, compact lists and completion alerts stay in the browser |
| Hardware | Capture, voice input, backlight, network provisioning and AGLink/JL require separate device integration |

For AI, set `AIGLASS_CHAT_URL`, `AIGLASS_MODEL` and `AIGLASS_API_KEY` before startup. See [HTTP services](../lvgl-home/README.md#http-services). Tests use marked local HTTP fixtures to exercise the contract independently of model or translation quality.

Limits are 32 MiB per file, 120 UTF-8 bytes per name, 32 entries per directory without pagination, 2,047 bytes per message and 255 bytes for navigation. Keep sources stable during transfers and avoid concurrent uploads with the same name. The protocol accesses paths without snapshots or upload arbitration. The browser stores binding, metadata and tasks locally and file bodies in IndexedDB. The service stores its binding in the runtime.

## Protocol and directories

`POST /api/host/rpc` requires `Content-Type: application/json` and `X-Aiglass-Host: 1`. See [phone protocol v2](../lvgl-home/README.md#phone-protocol-v2). The bridge forwards allowlisted operations over fixed sockets without shell commands or cross-origin access.

Only `hello` and `pair` work without `credential`. `hello/ping/status` report runtime and capabilities. `media_control:false` and `wifi_provisioning:false` indicate unavailable phone operations. `notify/input` acknowledge queue insertion. UI processing and any AI call happen later.

```text
Application/host-debug/          Entry points, bridge, build configuration, web UI and tests
.host-debug/
  deps/                         Verified sources and headers
  tools/                        Workspace Node.js and test browser
  cache/                        Downloads and npm cache
  tmp/                          Build and browser temporary files
  build/, build-asan/           Native builds
  runtime/                      Sockets, framebuffer and data/{inbox,notes,media}
  test-*/, browser-*/           Isolated test runtimes
  logs/, reports/               Logs, screenshots and failure traces
```

Root Git rules ignore `.host-debug/`. H5 dependencies and outputs live under `Application/mobile-app/node_modules` and `Application/mobile-app/dist`.

## Tests

After building, use the isolated default test port 8788 or pass `--port`. The browser setup targets Playwright 1.64.1 and Chromium headless shell 1248.

```bash
export PATH="$PWD/.host-debug/tools/node/bin:$PATH"
export TMPDIR="$PWD/.host-debug/tmp"
export PLAYWRIGHT_BROWSERS_PATH="$PWD/.host-debug/tools"
export PYTHONDONTWRITEBYTECODE=1
# Install the test browser once
node Application/mobile-app/node_modules/@playwright/test/cli.js install chromium --only-shell
python3 Application/host-debug/tests/run.py

python3 Application/host-debug/host.py build --sanitize
AIGLASS_TEST_BINARY="$PWD/.host-debug/build-asan/aiglass-host" \
  python3 Application/host-debug/tests/test_native.py
```

| Layer | Coverage |
| --- | --- |
| Native | Language, binding persistence, revocation, credentials, files, paths, editor, messages, repeated visits to 16 pages and HTTP text and downloads |
| Browser | Independent preferences, pairing, reconnect, transfer pause, resume, retry, recovery and message layout |
| ASan/UBSan | Memory access, undefined behavior and clean shutdown |

The default is 640 × 480. Test records and screenshots remain in the workspace. See [test design](../../docs/en/architecture/host-simulator.md#13-test-design).
