# Controlled media C API

**English** · [中文](CONTROLLED_MEDIA_CN.md)

`apps/src/media/ag_media.h` provides an optional in-process interface for a custom controlled host, using AGLink, RT Media and MPP. Always-on LVGL uses [vm_media](../../mpp-media/README.md).

## Calls and ownership

| API | Behavior |
| --- | --- |
| `ag_media_open` | Takes mode and media locks, opens AGLink and owns the application callback |
| `ag_media_photo` | Captures a JPEG through the video module's RT Media path |
| `ag_media_record_start` | Receives audio through AGLink or reuses the RT Media/MPP video pipeline |
| `ag_media_record_stop` | Stops locally, sends VIDEO_END for video or a generic result for audio |
| `ag_media_status` | Reports mode, controller stop or disconnect, and media errors |
| `ag_media_close` | Stops, closes channels and frees resources |

This API skips standalone `*_app_init()`, serial command parsing and `AG_VD_POWER_OFF`. The custom host owns application state and power policy. See the [standalone protocol](AGLINK_PROTOCOL.md) for its separate completion and shutdown sequences.

Serialize all external calls on one worker. Use one instance. The common layer owns the AGLink callback, so keep standalone programs and other global RT Media/MPP initializers inactive. The callback handles audio under a lock. The control thread handles stop and teardown outside the callback.

Defaults are `dev_id=0`, photo channel 4 and JPEG quality 80. Select an enabled YUV preset. With both dimensions zero, the photo uses preset JPEG dimensions if available, falling back to channel resolution. Video uses channel 0's DTS preset. Output goes to a new caller-specified path. Existing files and legacy `media.config` remain unchanged. There is no gyro sidecar.

## Formats and protocol

Video sends `AG_VD_VIDEO_START` and `AG_VD_VIDEO_END` and handles `AG_AD_VIDEO_STOP`. Video audio expects mono 16 kHz 16-bit PCM for MPP AAC encoding.

Recording concatenates `AG_AD_AUDIO` payloads in order without Ogg framing, Opus encoding or WAV conversion. A local stop closes the file and sends `AG_VD_GENERIC_RESPONSE`. Empty recordings return `-ENODATA`. The UAPI has no `AG_VD_RECORD_AUDIO_STOP`. The controller must stop its own audio stream.

Cancellation and teardown wait for outstanding synchronous RT Media/MPP calls. The API has no playback, output volume or live camera preview.

## Development library

Run `make -C Application media AIGLASS_BSP_ROOT=/path/to/bsp` with a full BSP to produce these files.

```text
Application/aiglass-apps/output/dev/include/ag_media.h
Application/aiglass-apps/output/dev/lib/libaiglass_media.a
Application/aiglass-apps/output/dev/lib/aiglass-media.ldflags
```

The archive contains only `take_video.c` and `ag_media.c`. Link host objects first, then the archive, then BSP dependencies from the flags file. Regenerate it when moving or switching BSPs because it contains absolute paths. `all` builds the seven applications and this optional library. The rootfs overlay excludes development archives. The common layer needs AGLink UAPI headers and the video implementation needs V821 MPP headers and libraries.
