# V821 runtime modes

**English** · [中文](../../zh-CN/architecture/runtime-modes.md)

The startup service selects one of two mutually exclusive device roles. Stop the previous process cleanly and check the firmware's resource assignments before switching. There is no in-process mode switch. The board DTS belongs to the firmware configuration.

The [Linux simulator](host-simulator.md) is a development environment for the always-on UI. It shares UI and service code, supplies software display and input, and runs independently of V821 firmware, MPP and the controlled programs. See the [host guide](../../../Application/host-debug/README.md).

| Feature | Always-on UI | JL-controlled |
| --- | --- | --- |
| Control and display | V821 runs LVGL continuously | JL initiates operations with LVGL off |
| Application | `lvgl-home` and `mpp-media` in an existing display host | Standalone programs in `aiglass-apps` |
| Photo | MPP VI → VENC JPEG | E907/RT Media fastboot capture, Linux photo application completes the operation |
| Video | MPP VI → VENC → MUX | RT Media → MPP pipeline |
| Audio | Configurable local V821 MPP AI | Controller audio over AGLink |
| Stop recording | Stop and release the local AI channel | Receive `AG_AD_RECORD_AUDIO_STOP` |
| Power | Media operations leave the device on | Coordinated `AG_VD_POWER_OFF` |
| HTTP AI | LVGL service layer | Outside the standalone media programs |

## Always-on UI data flow

```text
LVGL action → service worker → vm_media API → V821 Eyesee MPP
                                           ├─ VI → JPEG VENC → JPEG file
                                           ├─ VI → H.264 VENC ─┐
                                           │  AI → AAC AENC ──┴→ MUX → MP4
                                           └─ AI → PCM WAV → recording / ASR
```

Local capture is independent of AGLink, JL audio, RT Media, user-space ALSA, V4L2 ioctl and FFmpeg.
MPP SYS initializes on the first media operation and remains active until services close. Capture channels run only when needed. If the display host manages SYS for MPP VO, set `manage_system=false`. Initialize SYS before starting the media service and exit SYS after closing it.

See the [local MPP backend](../../../Application/mpp-media/README.md). The camera page offers controls and status without live preview. Playback and output volume are outside the implementation. HTTP and media share a service control worker, so long jobs can delay control requests. MPP data processing and WAV capture run on internal threads.

## Controlled transport

The fastboot reference uses this path.

```text
External controller (JL)
    ↕ UART2 in the reference configuration
V821 E907: aglink_rpbuff_uart_init(CONFIG_RPBUFF_UART_PORT)
    ↕ RPBuf
V821 Linux: rpbuf-aglink driver ↔ Netlink ↔ libaglink ↔ ai_glass_*
```

Check `src/main.c` and `defconfig` under `SDK/TinaLinux 5.0/rtos/lichee/rtos/projects/v821_e907/aiglass_fastboot/` and `rpbuf_aglink` in the fastboot Linux `board.dts`. The RTOS enables `CONFIG_COMPONENTS_RPBUF_UART=y` and `CONFIG_RPBUFF_UART_PORT=2` on PL04/PL05. Check UART routing against the schematic and configuration for your own PCB.

The project disables LVGL in this role. AGLink itself allows independent display policies. Linux applications leave `/dev/ttyS2` to the E907. Adapt the JL protocol implementation, baud rate and electrical connections to the hardware.

## V821 startup

The `aiglass-apps` package installs `/etc/media/v821-mode.sh`. Example board invocations follow.

```sh
# Supply the path to an existing display host that integrates lvgl-home.
/etc/media/v821-mode.sh ui /usr/bin/glasses-ui

# Board startup supplies the selected AG_MODE value or name.
/etc/media/v821-mode.sh controlled video
/etc/media/v821-mode.sh controlled 6  # standalone audio recording
```

The controlled branch accepts allowlisted applications. The script transfers signal handling with `exec` and leaves existing processes alone. The BSP startup service reads the selected mode from the E907 boot flow. The script has no RTC, sysfs or UART parser.

LVGL services and all seven standalone entry points take `/tmp/v821-mode-owner.lock`. The local MPP backend, standalone applications and controlled media API protect media resources with `/tmp/v821-media-owner.lock`. Competing starts return an error. Disable legacy autostart services that ignore these locks.

Always-on firmware must give Linux MPP ownership of the camera, ISP and encoder. Prevent E907 fastboot/RT Media from reserving those channels. Controlled operation uses its matching E907, RPBuf and RT Media configuration. Changing only the Linux executable cannot resolve firmware contention.

## Building and linking

- `make -C Application local-media ...` builds `libv821_mpp_media.a` for the UI.
- `make -C Application all ...` builds seven controlled applications and optionally `libaiglass_media.a`.
- Link the LVGL host only to the local MPP library. Keep the two media APIs in separate processes.
- Use headers and libraries from the full V821 BSP for the target types and ABI.
- The Linux host has its own native build and integration tests for the shared UI, pairing, files and HTTP services.

See the [AGLink protocol](../../../Application/aiglass-apps/integration/AGLINK_PROTOCOL.md) for command directions, payloads and completion sequences.
