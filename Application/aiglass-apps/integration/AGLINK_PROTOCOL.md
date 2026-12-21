# AGLink protocol for JL-controlled V821 operation

**English** · [中文](AGLINK_PROTOCOL_CN.md)

This guide covers V821 application messages, state transitions and the integration work for JL firmware. The controller requires a separate implementation. Always-on LVGL uses a local MPP interface.

The reference is BSP `bsp/include/uapi/aglink/ag_proto.h` with `AGLINK_VERSION="1.0.0.1.3.2505301030"`, together with `ag_wrap.h`, seven applications and `sys_info.c`. Check IDs, layouts and application support against the matching target UAPI.

## 1. Transport and responsibilities

The fastboot reference path is external controller UART2 ↔ V821 E907 ↔ RPBuf ↔ Linux AGLink driver ↔ Netlink (protocol 29 in the user-space header) ↔ libaglink ↔ application.
E907 calls `aglink_rpbuff_uart_init(CONFIG_RPBUFF_UART_PORT)` with port 2 from defconfig. Linux applications leave UART access to the BSP. Use the matching pin configuration for `aiglass` or `aiglass_fastboot`.

JL coordinates power, startup, mode selection, protocol exchange and audio for relevant modes. The BSP handles serial framing and forwarding over E907/RPBuf to Linux. Some AD messages terminate in the E907 or kernel. Events such as `AG_AD_DIS_LINE` may originate inside that path. Check their source before implementing UART transmission on JL.

## 2. UAPI layout and UART configuration

The RTOS reference uses `checksum=0`. With `AGLINK_HDR_CKSUM` disabled the UAPI layout is as follows.

| Offset | Type / bytes | Field |
| --- | --- | --- |
| 0 | uint16 / 2 | `tag`, protocol marker `AW` |
| 2 | uint8 / 1 | `type`, AD or VD enum by direction |
| 3 | uint8 / 1 | `ch` |
| 4 | uint16 / 2 | `seq` |
| 6 | uint16 / 2 | `len` in payload bytes |
| 8 | byte[] | `payload` |

This is the packed in-memory layout on a little-endian target. Decode direction first because AD and VD reuse numeric values. Read and write multibyte and unaligned fields bytewise to avoid the natural padding of JL structures.

The package supplies prebuilt `libaglink.a`. Full wrapper, E907 framing and flow control sources belong to the BSP. Establish UART `ch` values, sequence and acknowledgment rules, escaping, fragmentation, retransmission, handshake and baud rate from the BSP implementation or captured traffic. Enabling checksums changes the header. Match the peer's CRC algorithm and coverage.

`protocol_contract.c` checks mode and message IDs and key structure sizes using static assertions against the BSP headers.

```sh
cc -std=c11 -fsyntax-only -I /path/to/bsp/user_headers/include/bsp \
    Application/aiglass-apps/integration/protocol_contract.c
```

## 3. Mode selection

The original startup flow obtains `ag_time.mode` from `AG_AD_TIME`. The E907 example writes the mode into a reserved RTC field. Board startup passes the decoded selection to Linux.

| AG_MODE | Name | V821 application |
| --- | --- | --- |
| 0 | PHOTO | `ai_glass_photo` after fastboot capture |
| 1 | VIDEO | `ai_glass_video` |
| 2 | DOWNLOAD | `ai_glass_download` |
| 3 | OTA | `ai_glass_ota` |
| 4 | AI | No standalone program |
| 5 | NORMAL | `ai_glass_normal` |
| 6 | RECORD_AUDIO | `ai_glass_audio` |
| 7 | IDLE | No media task |
| 8 | LIVESTREAM | `ai_glass_livestream` |

`/etc/media/v821-mode.sh controlled <name-or-value>` accepts allowlisted choices and rejects unknown or unsupported modes. The BSP startup service handles mode retrieval and scheduling. The script accepts a decoded argument without UART or RTC access.

`struct ag_time` is packed, aligned to 2 bytes and 14 bytes long. Its fields are mode (uint8 at 0), timestamp (uint64 at 1), timeout (uint8 at 9), width (uint16 at 10) and height (uint16 at 12). Video uses width and height for the thumbnail. Check timestamp units and timeout flow control in the corresponding E907 implementation.

## 4. Media messages

AD enters the V821 processing path. VD travels from V821 toward the controller.

| Direction | ID | Message | Payload and behavior |
| --- | --- | --- | --- |
| AD | 1 | TIME | `ag_time` with startup mode and parameters |
| AD | 5 | AUDIO | PCM for video, unchanged payloads for standalone recording |
| AD | 7 | VIDEO_STOP | No application payload. Stop current video |
| AD | 8 | RECORD_AUDIO_STOP | No application payload. Sync and close audio and update the media index |
| AD | 10 | TAKE_SG_PHOTO | Defined by UAPI. Linux photo lacks an active capture handler |
| AD | 16 | SAVE_SYS_LOG | Triggers photo completion in the original app, with capture already done |
| VD | 1 / 2 | SYNC_1 / SYNC_2 | `ag_sync` with mode and five-byte str. Normal and other apps send SYNC_2 with `U_OK` |
| VD | 3 / 4 | THUMB / THUMB_END | Thumbnail chunks and end marker. Match the library's fragmentation |
| VD | 5 | POWER_OFF | Power coordination after either success or failure |
| VD | 8 | VIDEO_START | Sent after local video initialization |
| VD | 9 | VIDEO_END | Defined by UAPI. Original standalone video succeeds with THUMB_END and POWER_OFF |
| VD | 16 | RECORD_AUDIO_START | Local recording ready for controller audio |
| VD | 17 | SG_PHOTO_END | Defined by UAPI. Linux photo lacks in-session single capture |
| VD | 21 | GENERIC_RESPONSE | `ag_generic_rsp` with mode and code, both uint8 |

Original video audio is mono 16 kHz 16-bit PCM sent to MPP AAC. Preserve sample boundaries and change parameters on both ends together. At 32,000 bytes/s, payload alone requires about 320 kbit/s with 8N1. 115200 baud is insufficient. Follow BSP configuration for the actual baud rate.

Standalone recording writes `AG_AD_AUDIO` payloads in order to `.opus` without Ogg framing or Opus encoding. Agree on codec and packetization explicitly. The UAPI defines a 1,024-byte audio structure. Check the firmware's packet limit and fragmentation behavior before selecting sizes. A uint16 TX length alone gives no safe packet limit.

## 5. Operation sequences

### Video

1. JL and board startup select VIDEO and launch `ai_glass_video`.
2. V821 initializes RT Media, AAC and MP4 and sends `AG_VD_VIDEO_START`.
3. The controller streams PCM in `AG_AD_AUDIO` while the V821 camera supplies video.
4. The controller sends `AG_AD_VIDEO_STOP` and stops audio.
5. V821 completes muxing and file sync, handles the index and gyro file, sends the thumbnail and `THUMB_END`, then sends `POWER_OFF`. On failure it sends `GENERIC_RESPONSE` before `POWER_OFF`.

The video program releases resources on early stop during initialization, disconnect or exit. AP/STA configuration and PCM use separate handlers. Wait for `VIDEO_START` before sending audio and for completion after requesting stop.

### Standalone audio

1. Select RECORD_AUDIO and start `ai_glass_audio`.
2. After `RECORD_AUDIO_START`, send the agreed `AG_AD_AUDIO` format.
3. Stop sending audio and send `AG_AD_RECORD_AUDIO_STOP`.
4. V821 syncs and closes the file and updates the index. Success sends `POWER_OFF`. Failure sends an error response first.

The UAPI defines no `AG_VD_RECORD_AUDIO_STOP`. JL must start and stop its own microphone. Closing a file on V821 leaves controller capture under JL control. The always-on UI manages local audio input separately.

### Fastboot photo

Mode selection and capture occur during E907/RT Media startup. Linux `ai_glass_photo` waits for `AG_AD_SAVE_SYS_LOG` and sends `POWER_OFF`. It has no `TAKE_SG_PHOTO` handler. For repeated single shots in one session, implement a control service using the optional controlled media C API.

## 6. System information and errors

Standalone applications call `aglink_info_app_init()`. `apps/src/misc/sys_info.c` handles version, temperature, storage, media counts and deletion. Wi-Fi, OTA, downloads and streaming use application-specific handlers. Run one controlled application per device because it owns the AGLink callback.

Common codes include 0 SUCCESS, 1 REJECTED, 2 NOMEMORY, 3 WRITE_FILE, 4 READ_FILE, 5 PROCESS, 6 NETWORK, 7 PARAMETER, 15 DISK_FULL, 16 MOUNT_DISK and 17 UNKNOWN. Consult BSP UAPI for the full list. `POWER_OFF` alone conveys no success status.

JL must implement completion checks, power actions and a timeout and recovery policy for missing notifications. Forced power loss can leave incomplete files without a recovery guarantee.

## 7. Integration checklist

- The V821 role selector launches one application. All seven use mode locking and handle media stop and resource release.
- Match the prebuilt BSP AGLink library, E907 bridge and board UART settings. Use vendor implementation details or captured traffic for the complete wire protocol and adapt JL independently.
- Firmware supplies board startup and hardware ownership. See [runtime modes](../../../docs/en/architecture/runtime-modes.md).
- `libaiglass_media.a` supplies in-process start and stop calls. The host provides UART command handling and its own completion policy. See the [controlled media API](CONTROLLED_MEDIA.md).
