# LVGL UI and services

**English** · [中文](../../zh-CN/architecture/lvgl-home.md)

[Application/lvgl-home](../../../Application/lvgl-home/) provides the always-on UI and its services. The display host starts LVGL 8.3/8.4, registers display and input drivers, advances the clock and calls `lv_timer_handler`. The module builds a view under an LVGL parent at a default size of 640 × 480. See the runnable [host example](../../../Application/host-debug/main.c). Board integrators supply the display host.

## The UI and two service threads

```mermaid
flowchart TB
    View["LVGL thread · on_action"] -->|submit| Jobs["Job queue · 8 slots"]
    Jobs --> Worker["worker_thread"]
    Worker -->|results| Results["Result queue · 16 slots"]
    Worker --> Status
    Phone["ag_phone_thread"] -->|messages| Results
    Phone --> Status["Shared state · ag_status_t"]
    Results -->|poll| Tick["LVGL thread · tick"]
    Status -->|status| Tick
```

`on_action` and `tick` run on the same LVGL thread. Only that thread touches UI objects.
The worker serializes slow tasks and owns the media handle. The phone thread handles sockets, pairing, file chunks and messages independently. Both feed updates back to the UI. The MPP backend can run internal capture threads.

The public interfaces are [aiglass_home.h](../../../Application/lvgl-home/aiglass_home.h) and [aiglass_services.h](../../../Application/lvgl-home/aiglass_services.h). Hosts use an opaque `ag_services_t *`. [aiglass_internal.h](../../../Application/lvgl-home/aiglass_internal.h) defines queues, locks, descriptors and media handles.

## Display language

Both pairing and Settings expose the language switch. `ACT_UI_LANGUAGE` updates view state, persistent labels and the redraw flag. `ag_services_save_language` stores `.ui-language` under the service data root, outside phone-visible directories. A missing or invalid preference selects English. The translation page keeps its own `target_language`.

## Creation and destruction

1. After initializing LVGL, call `aiglass_home_create_with_config` on the UI thread and retain the returned `view`. `aiglass_home_create` uses defaults. `aiglass_home_show` creates and loads a separate screen and returns the screen object. Pass the original view to `aiglass_home_open`, `aiglass_home_key` and `aiglass_home_group`.
2. `ag_services_config_init` reads `AIGLASS_*` configuration. `ag_services_open` takes the role lock if hardware access is enabled, prepares a private root with `notes/`, `media/` and `inbox/`, initializes pairing and listeners, then starts both service threads.
3. The view reads initial status. A working service starts on pairing for an unbound phone and the menu for an existing binding. Internal service creation can fail while still displaying the menu. Check the footer for errors.
4. `lv_obj_del(view)` calls `destroy`, which deletes the view timer, closes any input it manages and frees the focus group.

| Configuration | Owner | On view deletion |
| --- | --- | --- |
| Omit `.services`, optionally set `.services_config` | View | Calls `ag_services_close` and joins the background threads |
| Supply `.services`, as in the host example | Host | View requests cancellation of outstanding work. Host closes services afterwards |

Closing sets a stop flag, wakes waiters and joins both threads. The worker closes media before exiting. See [LVGL integration](../../../Application/lvgl-home/README.md#integrating-with-lvgl).

## From click to redraw

[aiglass_home.c](../../../Application/lvgl-home/aiglass_home.c) stores a per-view `ui_state_t` in the root object's `user_data`. Status, notification, back and footer controls persist. Sixteen logical pages share one `body`. The state holds the current page, up to 16 history entries, drafts, file selections and request IDs.

1. A `binding_t` associates a button with an action and argument. `on_action` handles `ACT_*` actions. It calls `navigate` for page changes and `submit` for service jobs such as sending text.
2. `navigate` updates the page and sets `rebuild`. `aiglass_home_page` can return the new number before the next eligible `tick` replaces the old widgets.
3. Every 50 ms, `tick` reads optional evdev input, checks pairing and notification sequence changes, and drains up to four results. An open modal editor defers rebuilding until dismissal. The clock and dynamic status refresh about once a second.
4. `render_page` clears the focus group and `body` children, resets widget pointers and calls the selected `make_*` function. Keep persistent data in view or service state. Child pointers expire on rebuild.

Attach an encoder or keyboard to `aiglass_home_group` or forward keys via `aiglass_home_key`. Avoid reading the same evdev device twice. The [games](../../../Application/lvgl-home/aiglass_game.c) own a 40 ms LVGL timer that is freed with the game object. See [layout constraints](../../../Application/lvgl-home/docs/layout.md).

## Following a chat request

Trace a single request ID across the [UI](../../../Application/lvgl-home/aiglass_home.c), [scheduler](../../../Application/lvgl-home/aiglass_services.c) and [HTTP client](../../../Application/lvgl-home/aiglass_http.c).

```mermaid
sequenceDiagram
    participant UI as LVGL thread
    participant S as Service queues
    participant W as Worker
    participant API as Chat server
    UI->>S: Submit AG_CHAT
    S-->>UI: Nonzero ID
    W->>S: Take ag_job_t
    W->>API: chat_request
    API-->>W: Complete JSON response
    W->>S: ag_publish
    UI->>S: ag_services_poll
    S-->>UI: Result with the same ID
    UI->>UI: Update conversation and schedule redraw
```

`ACT_SEND` submits `AG_CHAT` and records `pending_id`. The worker follows `execute_job → ag_http_job → chat_request`. The user can navigate away. `receive_result` updates the conversation cache and requests a chat redraw only if chat is still open.

| Operation | Contract | Implication |
| --- | --- | --- |
| Submit | `ag_services_submit` copies text and arguments, returning a nonzero ID or 0 with `errno` | Eight job slots, one pending request in this view |
| Consume | `ag_services_poll` removes one `ag_result_t` with `code` equal to 0 or negative errno | One consumer per service. `receive_result` ignores mismatched nonzero IDs |
| Snapshot | `ag_services_status` copies `ag_status_t` under a lock without consuming results | Safe for repeated checks of pairing, presence, recording, navigation and latest notification |

`id == 0` denotes an unsolicited event such as phone input or a backend stop request. When the result queue fills, `ag_publish` waits for numbered results and can drop unnumbered events. Phone `notify` and `input` use `enqueue_message`, which returns `-EAGAIN` to the sender on overflow. A second consumer can steal the awaited result and leave `pending_id` set indefinitely.

## Service paths

| Job | Worker behavior | UI implications |
| --- | --- | --- |
| `AG_CHAT`, `AG_TRANSLATE` | `chat_request` sends a non-streaming request to `AIGLASS_CHAT_URL` | Chat retains four successful exchanges. Translation has independent context. Visible text lives in the view |
| `AG_VOICE_CHAT`, `AG_VOICE_TRANSLATE` | `speech_request` records a temporary WAV for four seconds by default, requests recognition at `AIGLASS_ASR_URL`, then calls `chat_request` | Continuous subtitles wait at least 250 ms after each successful response. Capture and network delays introduce gaps |
| `AG_BROWSE`, `AG_DOWNLOAD` | `fetch_document` extracts text or saves a download to the inbox | Glasses initiate HTTP. Phone uploads use the [phone protocol](phone-communication.md) |
| `AG_READ_FILE`, `AG_WRITE_NOTE` | Directory descriptors constrain access. `ag_write_note` writes a temporary file before publishing | UI saves can replace a note. Phone `note` creates only |
| `AG_PHOTO`, `AG_AUDIO_START`, `AG_VIDEO_START` | `ensure_media` in [aiglass_media.c](../../../Application/lvgl-home/aiglass_media.c) opens `vm_media` on demand | Busy media returns `-EBUSY`. Disabled host hardware returns `-ENOTSUP` |

**Use `media_active` to check recording.** A successful `AG_VIDEO_START` clears `pending_id` while recording continues. The UI can submit `AG_MEDIA_STOP`. The worker also checks backend stop requests through `ag_service_media_poll`. MPP AI means audio input here. See [local media](../../../Application/mpp-media/README.md).

**Cancellation is cooperative.** `ag_services_cancel` records the ID. The UI releases `pending_id` when the matching result arrives. HTTP progress callbacks and the speech capture loop can check cancellation. A synchronous JPEG call waits for the driver. If a stop arrives during another request, `stop_after_cancel` cancels that request first and rechecks recording. Slow HTTP also delays media polling and status sampling.

## Extending the module

- For a new page, check `aiglass_page_t`, `titles`, navigation, `render_page`, host `control` bounds and the order of `englishNames` and `chineseNames` in the [debug UI](../../../Application/host-debug/web/app.js). Exercise back navigation, editor dismissal, focus and timer teardown.
- For a new job, update the enum bounds in `ag_services_submit`, dispatch in `execute_job`, cancellation, errors and `receive_result`. See the [HTTP contract](../../../Application/lvgl-home/README.md#http-services).
- Start with `test_07_page_lifecycles_and_frames` and `test_08_http_text_translation_browser_and_download` in [test_native.py](../../../Application/host-debug/tests/test_native.py).

[Architecture overview](README.md) · [Host thread model](host-simulator.md#5-threads-and-tasks)
