# Local V821 MPP media API

**English** · [中文](README_CN.md)

This C11 module serves an always-on LVGL host. `vm_media.h` exposes an interface to V821 sun300iw1 Eyesee MPP. Local capture works independently of AGLink, RT Media and external audio controllers. See [runtime modes](../../docs/en/architecture/runtime-modes.md) for the relationship to `aiglass-apps`.

## Reference implementations

The V821 examples live under `V821Vision_AMP/platform/allwinner/eyesee-mpp/middleware/sun300iw1/sample/`. The V851 example informs resource management only.

| Reference | Pattern used |
| --- | --- |
| `nopiskl_smartIPC_demo` | JPEG via `VI_GetFrame → VENC_SendFrameSync → VENC_GetStream` and WAV via AI Get/Release |
| `nopiskl_CDR_demo` | VI/VENC, AI/AENC, VENC/MUX and AENC/MUX binding and codec settings |
| V851 `APP/Application` | Ownership, cleanup by initialization state and publication of completed temporary files |

Key V821 calls and fields include `AW_MPI_AI_CreateChn(dev, chn, &attr)`, `AI_CHN_ATTR_S.nFrameSize`, `AIO_ATTR_S.mMicNum`, `VENC_SendFrameSync` and `VencEncppSharp_FollowISPConfig`. Use the target BSP's headers and libraries for types and ABI.

## Capabilities and lifecycle

| API | Behavior |
| --- | --- |
| `vm_media_open` | Validate configuration, acquire the media lock and optionally initialize MPP SYS |
| `vm_media_photo` | Start VI/ISP, encode and save one JPEG and release capture resources |
| `vm_media_record_start(..., VM_MEDIA_VIDEO, ...)` | H.264 MP4 with optional local AI/AAC track |
| `vm_media_record_start(..., VM_MEDIA_AUDIO, ...)` | Capture local AI in a background thread to 16-bit PCM WAV |
| `vm_media_status` | Report mode, asynchronous errors, stop flag and valid WAV data bytes |
| `vm_media_record_stop` | Stop input, join the WAV thread, stop encoding and muxing, unbind, release and finalize |
| `vm_media_close` | Reclaim remaining resources, exit SYS if owned and release the lock |

Serialize calls on the owning thread. Only one job can run at a time, including photos. MPP callbacks set error state only. Keep UI access and Stop/Destroy outside callbacks. WAV GetFrame polls at 100 ms intervals and reports five seconds without frames as an error. Normal stop closes the local AI channel.

Offline VI/VENC follows the V821 sample initialization order. After video binding, set H.264 SPS/PPS and start receivers before inputs. Stop inputs before encoding and MUX, then unbind and destroy. On initialization failure, unwind only acquired resources. A Stop/UnBind failure retains dependent resources and callback cookies, blocking replacement by new jobs. If close cannot release them, it returns an error and retains the instance and lock. The host must handle this or exit.

Output begins in a sibling `.part` file. Successful stop and sync publish a hard link without replacing an existing name. Use a filesystem supporting hard links, such as the reference ext4 UDISK. Failed recordings keep their partial files for diagnosis. Failed photos remove theirs. WAV stops at the RIFF 32-bit size limit. There is no automatic video segmentation or file repair.

## Configuration

Call `vm_media_config_init()`, adjust parameters, then call `vm_media_open()`. Match camera and microphone wiring and select `ai_device` and `ai_channel` for the actual codec/I2S route.

| Field | Default and constraints |
| --- | --- |
| `vipp / vi_channel / isp` | `0 / 0 / 0` |
| `venc_channel / mux_channel / aenc_channel` | `0 / 0 / 0` |
| `width / height / fps` | `1920 / 1080 / 30`, width divisible by 16 and even height |
| `video_bitrate` | `8000000` bit/s, H.264 CBR |
| `photo_quality` | `85` in 1..100 |
| `ai_device / ai_channel` | `0 / 0` |
| `sample_rate` | `16000`, accepts 8000/16000/32000/44100/48000 |
| `audio_channels` | `1`, accepts 1 or 2 with 16-bit PCM |
| `video_audio` | `true`, false creates silent MP4 without affecting standalone audio |
| `manage_system` | `true`, set false when the host initializes MPP SYS |

LVGL owns the display lifecycle throughout. Media leaves VO and power management to the host. With `manage_system=false` keep SYS active until media closes.

See [UI configuration](../lvgl-home/README.md) for environment variables. This module uses the configured local AI channel and reports errors if capture fails. Playback, output volume and live preview are outside its scope.

## Build and link

Prepare a matching compiler, archiver, kernel user headers and MPP staging in a full V821 BSP.

```sh
make -C Application local-media \
    CC=/path/to/riscv32-linux-musl-gcc AR=/path/to/riscv32-linux-musl-ar \
    V821_STAGING=/path/to/v821/staging_dir/target \
    V821_KERNEL_HEADERS=/path/to/v821/kernel/build/user_headers
```

The target builds `output/libv821_mpp_media.a` and `output/include/vm_media.h`. Supply an LVGL executable separately. `MPP_CFLAGS` can add defines and includes from the V821 CDR/IPC targets. Run `make -C Application/mpp-media help` for English help. Add `AIGLASS_LANG=zh` for Chinese build messages.

Link host objects, this archive, then V821 MPP dependencies. Follow the BSP's static or dynamic CDR/IPC flags for VI/ISP/VENC/AI/AENC/MUX, media_utils, ion and audio codecs. Include pthread and, if needed for RISC-V32 64-bit atomics, `libatomic`. The controlled `aiglass-media.ldflags` includes unrelated AGLink/RT Media dependencies.

## Integration checks

Use C syntax tree analysis, Cppcheck and the V821 examples to review calls. The LVGL layer supports `-fsyntax-only`.

Board acceptance should cover sensor/ISP/VIPP mapping, local AI routing, JPEG output, MP4 synchronization, repeated starts and stops, disk-full handling, interrupted input, `.part` publication and SYS ownership with the display host.
