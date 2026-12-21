# V821 glasses UI

**English** · [中文](README_CN.md)

This always-on module uses LVGL 8.3/8.4, Linux and local V821 MPP. Its default 640 × 480 landscape layout combines a black background, green outline icons, status header, side navigation and a persistent message footer. The [optical waveguide AR glasses project](https://oshwhub.com/sgsax/project_tiqnqiyt) inspired the layout. LVGL objects and drawing APIs render the UI and icons.

Integrate this module into an existing LVGL display application. The host supplies drivers and LVGL. This module ships separately from the seven standalone programs in `Application/Makefile` and uses the `Application/mpp-media` development library. The companion builds separately for H5.

[host-debug](../host-debug/README.md) builds the same UI, services and phone protocol on Linux with a software display, browser input and hardware disabled. Builds, dependencies, runtime data and reports stay in the workspace. See [simulator architecture](../../docs/en/architecture/host-simulator.md).

The UI starts in English. Select **Language / 中文** on the pairing screen or in Settings and **语言 / English** to switch back. The service stores `.ui-language` in its data directory independently of the translation target.

## Pages and features

| Page | Features | Requirements and limits |
| --- | --- | --- |
| Menu | Eight shortcuts in two rows, all apps, clock, network, phone and battery | IPv4 addresses and Linux power_supply |
| AI Chat | Text, conversation, speech and cancellation | HTTP chat endpoint and a PCM WAV ASR endpoint for speech |
| Translate | Chinese, English and Japanese targets, text, speech and continuous captions | Sequential recording, recognition and translation introduce gaps |
| Pair device | Six-digit code, persistent binding, unpair and reconnect | Shared C service. Network setup is separate |
| Phone | Heartbeat, notifications, drafts, files and byte counts | Unix socket or optional IPv4 TCP |
| Navigation and Cycling | Route text, speed and distance | Phone supplies positioning and route data |
| Recorder | Start, stop, elapsed time and files | Local MPP AI records 16-bit PCM WAV |
| Camera | Photo, start and stop video, files | VI/VENC JPEG and H.264/AAC MP4, configurable channels, no live preview |
| Files | Inbox, media and notes, text preview, confirmed deletion | 32 entries per directory, 8,191 preview bytes, playback disabled |
| Notes | Edit, save under another name and restore default note | UTF-8 up to 2,047 bytes per note |
| Web Reader | Enter HTTP(S) URL, extract text and cancel | Up to 256 KiB, without scripts, images or page layout |
| Settings | Language and brightness with 300 ms debounce | sysfs backlight, no output volume or playback API |
| Apps | Built-ins and HTTP(S) downloads | Saves to inbox without installing or executing files |
| Games | Planes, racing, dino run and targets with scoring, collision, pause and retry | Local LVGL drawing |
| Focus | Meditation timer, wooden fish counter and saved progress | Local `notes/focus.json`, no account or online progression |

Unavailable services and devices report errors. Use the on-screen keyboard for Latin input and phone drafts, speech recognition or a host input method for Chinese. The included font covers ASCII, common punctuation, kana and the basic CJK block with LVGL default fallback.

## Integrating with LVGL

Add these sources to the host. Include this directory and the LVGL, libcurl and local mpp-media header paths.

```text
aiglass_home.c
aiglass_game.c
aiglass_services.c
aiglass_http.c
aiglass_phone.c
aiglass_pairing.c
aiglass_media.c
fonts/aiglass_font_16.c
third_party/cJSON.c
```

Use C11, POSIX threads, Linux headers and libcurl 7.56+ with HTTP/HTTPS and MIME. Link the host LVGL, `libv821_mpp_media.a`, libcurl, pthread and BSP VI/ISP/VENC/AI/AENC/MUX dependencies. Align any host cJSON with bundled 1.7.19. Local media is independent of AGLink, RT Media, user-space ALSA, V4L2 ioctls and FFmpeg.

Build with `make -C Application local-media` and a full V821 BSP. See [local MPP](../mpp-media/README.md) and [runtime modes](../../docs/en/architecture/runtime-modes.md). Host builds use a separate entry point and a media substitute returning `ENOTSUP`.

Enable these options in `lv_conf.h`.

```c
#define LV_USE_USER_DATA 1
#define LV_USE_LABEL 1
#define LV_USE_BTN 1
#define LV_USE_BTNMATRIX 1
#define LV_USE_TEXTAREA 1
#define LV_USE_KEYBOARD 1
#define LV_USE_SLIDER 1
#define LV_TXT_ENC LV_TXT_ENC_UTF8
```

Keep `LV_FONT_DEFAULT` available for symbols and missing characters. Font bitmaps occupy about 671 KiB plus glyph descriptors and maps in read-only storage. Budget separately for UI, queues and HTTP buffers. For the LVGL allocator, start evaluation with a 256 KiB pool and measure peak usage on the board.

After initializing display and ticks, create the view on the LVGL thread.

```c
#include "aiglass_home.h"

ag_services_config_t linux_config;
ag_services_config_init(&linux_config); /* Read AIGLASS_* environment variables */

aiglass_home_config_t ui_config = {
    .width = 640,
    .height = 480,
    .services_config = &linux_config,
    .input_device = "/dev/input/event0"  /* Optional when the host provides input */
};
lv_obj_t *view = aiglass_home_create_with_config(lv_scr_act(), &ui_config);
/* The host continues to run lv_tick_inc() and lv_timer_handler(). */
```

Width spans `640..2048` and height `480..2048`, defaulting to 640 × 480. The host driver sets framebuffer resolution and rotation. Custom font line height must be 1..22. `aiglass_home_create(parent)` and `aiglass_home_show()` use the default size. `show()` returns a screen. Page and key APIs require the view returned by `create*()`.

Call all UI APIs on the LVGL thread. Use `aiglass_home_open(view, page)` for navigation and `aiglass_home_key(view, LV_KEY_...)` for direction, confirm, back and focus. Connect a keypad or encoder with `lv_indev_set_group(indev, aiglass_home_group(view))`. Forward back and game shortcuts through `aiglass_home_key()`. Give each evdev device a single reader.

Built-in evdev maps arrows to focus, scrolling and gameplay, Enter/OK to confirm, Esc/Back to return, volume keys to previous/next focus and Tab to next focus. Existing LVGL input handles touch.

`lv_obj_del(view)` releases UI objects, timers and input. By default the view owns services and cancels work, stops capture and joins threads on deletion. Destruction may wait for a driver or network cancellation. If the host supplied `.services`, call `ag_services_close()` after deleting the view. Each instance supports a single result consumer.

## Linux configuration

`ag_services_config_init()` reads the environment. Override fields after initialization and NUL-terminate strings. Initialization prepares storage and sockets. `hardware_access` defaults to true. The service takes the role lock and initializes MPP on the first media operation. User actions trigger capture and AI calls.

The Linux simulator sets `hardware_access=false`, skips role locking, backlight, battery and hardware, and links the `ENOTSUP` backend. UI, pairing, files and HTTP use shared source.

| Environment variable | Default and use |
| --- | --- |
| `AIGLASS_DATA_DIR` | `./aiglass-data`, creates notes, media and inbox. Parent must exist |
| `AIGLASS_SOCKET` | `bridge.sock` inside the data root, full path under 108 bytes |
| `AIGLASS_CHAT_URL` | Empty, full chat endpoint URL |
| `AIGLASS_ASR_URL` | Empty, full recognition endpoint URL |
| `AIGLASS_API_KEY` | Empty, optional shared Bearer token |
| `AIGLASS_MODEL` / `AIGLASS_ASR_MODEL` | Empty, sends the respective model field when set |
| `AIGLASS_SPEECH_SECONDS` | `4`, range 1..15 seconds |
| `AIGLASS_VIPP` / `AIGLASS_VI_CHANNEL` / `AIGLASS_ISP` | `0 / 0 / 0`, match the sensor/ISP/VIPP route |
| `AIGLASS_VENC_CHANNEL` / `AIGLASS_MUX_CHANNEL` | `0 / 0` |
| `AIGLASS_CAPTURE_WIDTH` / `AIGLASS_CAPTURE_HEIGHT` / `AIGLASS_CAPTURE_FPS` | `1920 / 1080 / 30`, width divisible by 16 and even height |
| `AIGLASS_VIDEO_BITRATE` | `8000000` bit/s |
| `AIGLASS_PHOTO_QUALITY` | `85`, JPEG quality 1..100 |
| `AIGLASS_AI_DEVICE` / `AIGLASS_AI_CHANNEL` / `AIGLASS_AENC_CHANNEL` | `0 / 0 / 0`, match microphone routing |
| `AIGLASS_AUDIO_RATE` / `AIGLASS_AUDIO_CHANNELS` | `16000 / 1`, 16-bit mono or stereo |
| `AIGLASS_VIDEO_AUDIO` | `1`, set 0 for silent MP4 |
| `AIGLASS_MPP_MANAGE_SYS` | `1`, use 0 when the host owns MPP SYS |
| `AIGLASS_ASR_MIME` | `audio/wav`, MIME changes do not convert PCM WAV |
| `AIGLASS_BACKLIGHT` | Empty, discovers `/sys/class/backlight/*/brightness` or accepts a full node path |
| `AIGLASS_INPUT_DEVICE` | Empty, optional Linux evdev path |
| `AIGLASS_PHONE_PORT` | `0` disables TCP |
| `AIGLASS_PHONE_BIND` | `127.0.0.1` IPv4 listen address |
| `AIGLASS_PHONE_TOKEN` | Empty, minimum 16 bytes when enabling TCP. Include on every request |

The process user must own the data directory with no group or other write access. File operations stay within three flat directories and skip symlinks. Uploads and downloads cap at 32 MiB without overwriting names. Confirm process exit before clearing stale sockets from the shared service. The [host lifecycle](../../docs/en/architecture/host-simulator.md#4-build-and-process-lifecycle) takes a runtime lock before cleanup.

`vm_media` uses local VI/VENC and optional AI/AENC for video, JPEG VENC for photos and local AI for audio. Capture starts and stops on demand without JL or power-off messages. SYS stays active until media close.

Photos, recordings and speech share a single media slot, mutually exclusive with controlled `ai_glass_*` processes. Output under media goes through `.part` before publication without legacy `media.config` or gyro files. Errors propagate to callers. Cancellation waits for synchronous vendor calls to return.

## HTTP services

Chat and translation use `POST AIGLASS_CHAT_URL` with `Content-Type: application/json` and optional `Authorization: Bearer ...`.

```json
{"model":"your-model","stream":false,"messages":[{"role":"system","content":"..."},{"role":"user","content":"Hello"}]}
```

Omit `model` if unset. Chat retains four successful exchanges. Translation uses separate instructions and history. Either response form works.

```json
{"text":"Example response"}
```

```json
{"choices":[{"message":{"content":"Example response"}}]}
```

Speech first captures a local WAV, then posts multipart/form-data to `AIGLASS_ASR_URL` with `file` and optional `model`. The `{"text":"recognized speech"}` result feeds chat or translation. Temporary speech files are removed on success, error and cancellation. Continuous captions repeat this process and show both recognition and translation. The ASR gateway must accept RIFF/WAVE with local 16-bit PCM at the configured rate and channel count. No controller Opus or stop message is required.

Connections time out after five seconds and requests after 30 seconds. Responses are limited to 256 KiB. Only HTTP(S) is accepted. Redirects are disabled. HTTPS uses libcurl CA validation. Web and download requests omit the AI API key. The worker handles network and media while an LVGL timer retrieves results.

## Phone protocol v2

The Unix socket requires the same UID and mode `0600`. Enable TCP explicitly with a token. Protect plaintext TCP with a trusted local network, USB/SSH tunnel or TLS gateway for remote access. H5 reaches this service through the HTTP bridge.

Messages are newline-terminated UTF-8 JSON under 16,384 bytes per line. Up to four clients can connect simultaneously. Optional request `id` is echoed. Except for `hello` and `pair`, supply `credential`. TCP also needs `token` on every request. Success includes `"ok":true`. Failure includes `"ok":false`, negative errno in `code` and a reason in `error`. A five-second ping interval is suitable. Presence expires after 15 seconds without success. Sockets close after 30 seconds without data.

| op | Fields | Behavior or result |
| --- | --- | --- |
| `hello` / `ping` / `status` | `credential` except for `hello` | `device`, `device_id`, `paired`, `version:2`, `battery`, `runtime`, `address`, `bytes_received`, `bytes_sent`, `navigation`, `capabilities`. Unknown battery is -1 |
| `pair` | Six-digit string `code` from the display | Returns a 64-character hexadecimal `credential` and saves the binding. Rejects another pairing while bound |
| `unpair` | `credential` | Revoke immediately and generate a fresh code |
| `notify` | `text` | Phone page and persistent footer, under 2,048 bytes |
| `input` | `target:"chat"` or `"translate"` and `text` | Open the page and fill a draft for confirmation on the glasses |
| `navigation` | `text`, `speed_kmh`, `distance_km` | Update navigation and cycling. Text under 256 bytes |
| `list` | `folder:"inbox"` / `"media"` / `"notes"` | Up to 32 entries in `files:[{"name":"...","size":123}]` |
| `put` | `name`, `offset`, `data_hex`, `final` | Write one inbox chunk. Return next `offset` and `final` |
| `get` | `path:"folder/name"`, `offset` | Return `data_hex`, next `offset` and `final` |
| `note` | `name`, `text` | Atomically create UTF-8 text under notes without replacement. Return `path`. Up to 2,047 bytes |
| `rename` | `path:"folder/name"`, `name` | Rename in place without replacement |
| `delete` | `path:"folder/name"` | Delete regular files in the allowed directories without following symlinks |
| `abort_put` | `name` | Remove an incomplete upload only. Succeeds if already absent |

`runtime` is `linux-host` or `v821`. Capabilities include `files/notes/rename/delete:true` and `media_control/wifi_provisioning:false`. Local MPP capability is independent of the phone protocol. V2 rejects unauthenticated legacy operations. `notify/input` acknowledge queued work or return `-EAGAIN` on overflow. The UI handles it asynchronously and requires confirmation to send to AI. File changes publish refresh events which can drop under pressure. Clients can list again.

Use names up to 120 bytes without leading dots, separators or newlines. Send up to 4,096 binary bytes per chunk in hex. Start uploads at offset 0, then use each returned offset. Send `final:true` on the last chunk or send an empty final chunk for an empty file. Offset zero resets the temporary upload. Avoid simultaneous same-name uploads. Resume offsets must equal the temporary file length. The last chunk publishes by atomic link.

First startup creates a stable `device_id`. An unbound instance displays a local six-digit code, withheld from `hello`. Compare IDs, call `pair` and store the credential locally. Five consecutive failures suspend pairing for 30 seconds. `.phone-binding.json` in the private data root uses mode 0600. One credential survives restart per instance. Recover with an authenticated `status`. To switch to a browser without the credential, unpair in **Phone → Pair device**. Existing files and completed actions remain intact.

```json
{"id":1,"op":"hello"}
{"id":2,"op":"pair","code":"123456"}
{"id":3,"op":"notify","credential":"<64 characters returned by pair>","text":"Leaving at 3 pm"}
{"id":4,"op":"input","credential":"<64 characters returned by pair>","target":"chat","text":"Introduce this project"}
```

The status snapshot retains the original latest `notify/input` text. The footer displays up to two lines with ellipsis. The host reads status through `ui.sock` and shows the entire message as plain text with line breaks below the frame.

Use the standard-library [reference client](tools/phone_client.py) from the repository root.

```bash
python3 Application/lvgl-home/tools/phone_client.py --socket .host-debug/runtime/data/bridge.sock hello
# Use the displayed code and securely store the returned credential.
python3 Application/lvgl-home/tools/phone_client.py --socket .host-debug/runtime/data/bridge.sock pair 123456
# Set AIGLASS_PHONE_CREDENTIAL for subsequent commands.
python3 Application/lvgl-home/tools/phone_client.py --socket .host-debug/runtime/data/bridge.sock ping
python3 Application/lvgl-home/tools/phone_client.py --socket .host-debug/runtime/data/bridge.sock input chat 'Hello'
# TCP also requires AIGLASS_PHONE_TOKEN. The watch command pings every five seconds.
python3 Application/lvgl-home/tools/phone_client.py --host 192.168.1.10 --port 8765 watch
```

## Host tests and static checks

The host builds with `-Wall -Wextra -Werror`. Native integration exercises the running LVGL process, files, rename, delete, notifications, drafts, navigation, notes and page lifecycle. HTTP uses labeled local fixtures. ASan/UBSan exercise runtime and exit. Browser tests compare actual bytes, authenticate and recover connections. See [host tests](../host-debug/README.md#tests).

[check_static.py](tools/check_static.py) runs `-fsyntax-only` with dependency headers and checks Python syntax, whitespace and font coverage. Supply real AGLink UAPI headers for the controlled media and protocol layout checks. `--vendor-syntax` uses tree-sitter and tree-sitter-c for vendor C syntax trees. Run from the repository root.

```bash
python3 Application/lvgl-home/tools/check_static.py --lvgl /path/to/lvgl-8.3.11 --curl-include /path/to/curl/include \
  --aglink-include /path/to/bsp/user_headers/include/bsp --vendor-syntax
```

Local media and vendor video builds require V821 Eyesee MPP development headers and libraries.

## Layout and fonts

The [layout guide](docs/layout.md) documents 640 × 480 dimensions and limits. Review the [schematic](docs/layout.svg) or see native screenshots under `.host-debug/reports/`.

[generate_font.py](tools/generate_font.py) converts Noto Sans CJK SC to 16 px, 1 bpp LVGL glyphs with Pillow and the Noto Sans CJK TTC. See [third-party sources](third_party/README.md) and [font license](fonts/OFL.txt).
