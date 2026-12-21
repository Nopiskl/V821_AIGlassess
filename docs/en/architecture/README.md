# V821 AI glasses architecture

**English** · [中文](../../zh-CN/architecture/README.md)

To trace a feature, identify the caller and the process that owns the hardware. For example, the on-screen shutter button calls Linux MPP through `lvgl-home`. A quick photo triggered by JL starts on the E907, and the Linux `ai_glass_photo` application completes the operation. Each path belongs to a different device mode.

For a first exercise, [start the Linux preview](../../../Application/host-debug/README.md), pair the companion in your browser and send a notification. Watch the message area at the bottom of the glasses display, then [trace the request into C](phone-communication.md#tracing-a-request-from-h5-to-c). You can run this exercise with a Linux host and a browser, without a board or external AI service.

## Where to start reading

| Development question | Guide | Source entry point |
| --- | --- | --- |
| Who chooses the program and owns the camera? | [Runtime modes](runtime-modes.md) | [v821-mode.sh](../../../Application/aiglass-apps/apps/files/v821-mode.sh) |
| How does a page submit work and display results? | [LVGL UI and services](lvgl-home.md) | `on_action` and `tick` in [aiglass_home.c](../../../Application/lvgl-home/aiglass_home.c) |
| Where does the browser get the glasses display? | [Linux host simulator](host-simulator.md) | `run` in [host.py](../../../Application/host-debug/host.py) |
| How does the phone pair, send text and transfer files? | [Phone communication](phone-communication.md) | [device.js](../../../Application/mobile-app/src/services/device.js) and [aiglass_phone.c](../../../Application/lvgl-home/aiglass_phone.c) |
| How does JL control recording and shutdown? | [AGLink protocol](../../../Application/aiglass-apps/integration/AGLINK_PROTOCOL.md) | [Controlled application manifest](../../../Application/aiglass-apps/MANIFEST.md) |

## System responsibilities

The two branches of `v821-mode.sh` are mutually exclusive startup choices. The dotted edge indicates code shared with the host simulator. JL7016 is an external controller. The E907 runs an RTOS inside the V821 and communicates with Linux through a driver.

```mermaid
flowchart TB
    Boot["V821 board startup service"] --> Script["v821-mode.sh"]
    Script -->|ui| Host["LVGL display host"]
    Host --> Home["lvgl-home UI and services"]
    Home -->|on device| Local["mpp-media capture and encoding"]
    Home --> HTTP["External HTTP services"]
    Script -->|controlled| Apps["Selected ai_glass_* program"]
    JL["JL7016 controller"] <-->|UART| E907["V821 E907 / RTOS"]
    E907 <-->|RPBuf| Linux["Linux driver and libaglink"]
    Linux <-->|AGLink| Apps
    Sim["Linux development host: aiglass-host"] -.->|shares| Home
    Phone["mobile-app H5"] <-->|HTTP| Bridge["Host bridge.py"]
    Bridge <-->|Unix socket| Sim
```

- **Always-on UI.** The integrator supplies an LVGL clock, display driver, input and event loop. `lvgl-home` provides pages, the phone protocol and application services. The UI stays up while camera and audio input start and stop per task.
- **JL-controlled operation.** In the fastboot example, the [E907 entry point](../../../SDK/TinaLinux%205.0/rtos/lichee/rtos/projects/v821_e907/aiglass_fastboot/src/main.c) initializes UART forwarding, obtains the requested mode and writes it to the RTC. Board startup passes the selected mode to the script. The Linux application exchanges commands and data through `libaglink`. See the [transport](runtime-modes.md#controlled-transport) and [mode table](../../../Application/aiglass-apps/integration/AGLINK_PROTOCOL.md#3-mode-selection).
- **Linux development host.** `host-debug` runs the shared C UI and services with a software display, simulated input and an H5 bridge. It starts independently of the board boot sequence. Hardware operations report that they are unsupported.

## How the same task differs by mode

| Task | Always-on UI | JL-controlled |
| --- | --- | --- |
| Photo | `AG_PHOTO` requests a JPEG through the local media API | Fastboot takes the photo and the Linux photo application waits for completion commands |
| Video and audio | Local encoding with optional local audio input | RT Media video pipeline with audio supplied over AGLink |
| Files | Phone `list`, `get` and `put` or HTTP download initiated by the glasses | Separate startup and communication flow in `ai_glass_download` |
| Completion | Service result appears while the UI continues running | Application follows the operation protocol and coordinates power-off |

The UI calls `vm_media_*` in [libv821_mpp_media.a](../../../Application/mpp-media/README.md). For media in a custom controller-driven process, see [libaiglass_media.a](../../../Application/aiglass-apps/integration/CONTROLLED_MEDIA.md). The libraries assume different audio sources, commands and power policies.

[Role and media locks](../../../Application/aiglass-apps/apps/src/misc/media_owner.h) coordinate participating Linux processes only. Before switching roles, check camera, ISP and encoder ownership in the firmware, especially whether the E907 has already started RT Media. See [V821 startup](runtime-modes.md#v821-startup).

## Board configuration

The [SDK directory](../../../SDK/TinaLinux%205.0/) supplies configuration and patches. Obtain the full Tina V821 board support package (BSP) separately. For a controlled startup problem, check these three layers in the `aiglass_fastboot` example.

| Layer | Reference | What to inspect |
| --- | --- | --- |
| E907 firmware | [RTOS defconfig](../../../SDK/TinaLinux%205.0/rtos/lichee/rtos/projects/v821_e907/aiglass_fastboot/defconfig) | UART forwarding and port selection against the board wiring |
| Linux kernel | [board.dts](../../../SDK/TinaLinux%205.0/device/config/chips/v821/configs/aiglass_fastboot/linux-5.4-ansc/board.dts) | The `rpbuf_aglink` node and the RPBuf controller it references |
| User space | [OpenWrt defconfig](../../../SDK/TinaLinux%205.0/openwrt/target/v821-aiglass_fastboot/defconfig) | Selection of `ai-glass`, `ai-glass-lib` and the required applications |

Package selection determines what the image contains. Board startup determines what runs on this boot. The repository supplies the V821 side. The JL side requires a matching protocol implementation.

## Build outputs

| Entry point | Output | Requirements |
| --- | --- | --- |
| [host-debug](../../../Application/host-debug/README.md) `host.py build` | Native `aiglass-host` and static H5 assets | Linux host dependencies, then `host.py run` for preview |
| [Application/Makefile](../../../Application/Makefile) `local-media` | Local media archive and headers | Full Tina V821 BSP and a display host integrating `lvgl-home` |
| Same Makefile, `all` | Seven standalone applications, AGLink and optional controlled media library | [BSP and toolchain](../../../Application/aiglass-apps/integration/BSP_DEPENDENCIES.md), controller and startup integration |

The [glasses hardware](../../../Hardware/V821_ai_glasses/) and [evaluation kit](../../../Hardware/AI_glass_avaota_suit/) have separate design files. See [building and linking](runtime-modes.md#building-and-linking) and the [documentation index](../README.md).
