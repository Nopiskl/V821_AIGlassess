# V821 phone companion

**English** · [中文](README_CN.md)

This standalone uni-app, Vue 3 and Vite project builds for H5. It includes first pairing, Home, Features, Store and Me. An HTTP bridge connects the phone to a running LVGL process. Files reach the runtime directory and messages enter the service queue.

English is the default. Tap **中文** at the top during pairing, or open **Me → Language** after pairing. The browser saves `v821-companion.language`. Changing languages preserves messages, nicknames and filenames.

## Start and connect

From the repository root, use Node.js 20+, Python 3.10+ and the host build dependencies.

```bash
export PATH="$PWD/.host-debug/tools/node/bin:$PATH"
export PYTHONDONTWRITEBYTECODE=1
python3 Application/host-debug/host.py build
python3 Application/host-debug/host.py run
```

Forward **8787** in VS Code Remote SSH. Open `http://localhost:8787/debug/` for the 640 × 480 LVGL display alongside H5, or `http://localhost:8787/` for H5 alone.

1. Read the device ID and six-digit code on the LVGL screen.
2. Choose **Find device**, compare IDs and enter the code.
3. Open Home after pairing. Refreshes and restarts restore the connection.
4. To switch browsers, unpair from **Phone → Pair device** in LVGL and use the new code.

The shared C service performs pairing. The phone stores the device ID and credential. The service authenticates application requests. Failed connections show offline and retain the binding. This authorizes the app independently of Wi-Fi provisioning, Bluetooth discovery and JL communication.

See [host-debug](../host-debug/README.md) for setup and runtime paths and [simulator architecture](../../docs/en/architecture/host-simulator.md) for pairing, protocol, transfers and storage. For phone UI work, leave the host running and use these commands as needed.

```bash
cd Application/mobile-app
npm ci
npm run dev:h5       # Port 5173, /api/host proxies to 8787
npm run build:h5     # dist/build/h5
npm run preview      # Port 4173, also requires the LVGL service on 8787
```

The application uses hash routing. A standalone static H5 deployment also needs a protocol gateway because the browser cannot access Unix sockets directly. H5 is the current build target.

## Features and limits

| Feature | Behavior |
| --- | --- |
| Connection | One binding, six-digit pairing, automatic reconnect, manual disconnect, reconnect and unpair |
| Files | List actual inbox/media/notes, preview text and images, rename and bulk delete. Up to 32 entries per directory |
| Transfers | Bidirectional 4,096-byte chunks, pause, resume, cancel, retry and recovery after refresh. Existing names are protected |
| Notes | Phone creates notes. Read, download and export LVGL edits |
| Messages | Phone page and persistent footer in LVGL. Full text with line breaks below the preview |
| AI and translation drafts | User confirms on the glasses before sending. Configure the service separately |
| Navigation | Sends route text with zero speed and distance. No positioning or route planning |
| Media control | Photo, audio and video require hardware. Host buttons are disabled |
| Store | Local tools, templates, search, favorites and phone themes. No payment, installation or firmware update |
| Me | Language, nickname, light/dark theme, compact lists, completion alerts, favorites and history cleanup |

See [phone protocol v2](../lvgl-home/README.md#phone-protocol-v2). Successful `notify/input` replies acknowledge enqueueing. The UI updates asynchronously, and AI processing is separate. Limits are 32 MiB per file, 120 UTF-8 bytes per name, 2,047 bytes for regular text and 255 bytes for navigation.

Unpairing cancels unfinished tasks and keeps files. Disconnecting or refreshing pauses tasks for later resumption. Failed transfers retry from the beginning. Keep the source unchanged and avoid concurrent same-name uploads. The protocol has no source snapshots or multi-client upload arbitration.

## Structure and storage

```text
src/
  pages/               Main tabs, pairing, files, control, content and device management
  components/          Shell, tabs, sheets, icons and file thumbnails
  services/
    i18n.js, zh.json   Language preference and Chinese translations of English strings
    device.js          Shared device service, reactive state and route guards
    host-device.js     Pairing, protocol calls, file transfers and polling
    limits.js          Shared file size limit
    blob-store.js      IndexedDB persistence and export
    catalog.js         Local store catalog
  static/              Product illustration and icons
  styles/theme.css     Global styles and light/dark themes
```

`v821-companion.host.v1` stores binding, file metadata and preferences. IndexedDB `v821-companion-files` stores phone file contents. Only explicit transfers send files to the paired service. There is no account or cloud sync. Legacy simulator storage stays separate and untouched. Clearing site data deletes browser-local content and leaves LVGL files intact. If the credential is lost, unpair in LVGL before pairing again.

## Tests

After building, run `python3 Application/host-debug/tests/run.py` from the root or `npm test` here. Native and browser tests cover language persistence, real file contents, note editing, messaging, pairing, reconnect, revocation, retry and message layout. Reports, screenshots, browser dependencies and test data live under `.host-debug`.

[Home](docs/screenshots/en/home.png) · [Features](docs/screenshots/en/features.png) ·
[Store](docs/screenshots/en/store.png) · [Me](docs/screenshots/en/me.png) ·
[Welcome](docs/screenshots/en/welcome.png) · [Pairing code](docs/screenshots/en/setup.png)

## Design and assets

Colors, cards and themes draw on [AICERT_APP](https://github.com/Nopiskl/AICERT_APP). Device presentation, navigation and files are independent of its login and Supabase services. The companion Android software in the [hardware reference](https://oshwhub.com/sgsax/project_tiqnqiyt) informed device and transfer workflows. The generated glasses illustration keeps its original aspect ratio. See [assets](docs/ASSETS.md).

## Build dependencies

The [uni-app CLI](https://uniapp.dcloud.net.cn/quickstart.html) dependencies are pinned in `package-lock.json`. Node.js 22 may report a known circular dependency warning from the CLI. Check the command exit status.
