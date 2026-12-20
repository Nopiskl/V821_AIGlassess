# AIGlass application manifest and provenance

**English** · [中文](MANIFEST_CN.md)

`apps/` contains independently maintained source imported from `platform/allwinner/eyesee-apps/demo_ai_glass` on 2026-10-21. The build reads the BSP sysroot and compiles local sources. `apps/src/Makefile` installs AGLink headers and `libaglink.so` in the private `build/pkg-install` tree, leaving BSP staging unchanged.

This repository imported `aiglass-apps-1.0.0.tar.gz` into `Application/aiglass-apps` on 2026-10-22. The original archive has the following SHA-256 digest.

```text
c5f5086b2133776c024d26646cf2bae38efe0e236ca729ebba7c9edb1eaeefdf
```

## Component responsibilities

- `Application/Makefile` provides a common entry point. `envsetup.sh` returns nonzero on dependency errors.
- Livestream builds against the BSP's MPP configuration, codecs, detection and media libraries.
- `apps/src/media` reuses the RT Media/MPP pipeline and resource lifecycle from `take_video.c`.
- `v821-mode.sh` selects one of seven programs. They participate in role and media locking. Recording paths release resources on stop, disconnect and exit.
- The always-on UI uses a separate `mpp-media` module. The application package retains the original prebuilt static libraries unchanged.

| Target | Package output | Main BSP dependencies |
| --- | --- | --- |
| `lib` | `/lib/libaglink.so` | Kernel AGLink UAPI |
| `media` | `output/dev/lib/libaiglass_media.a`, headers and linker flags | RT Media, Eyesee MPP, AGLink |
| `normal` | `/bin/ai_glass_normal` | wirelesscommon |
| `photo` | `/bin/ai_glass_photo` | wirelesscommon |
| `audio` | `/bin/ai_glass_audio` | wirelesscommon |
| `download` | `/bin/ai_glass_download` | wirelesscommon, wifimanager |
| `ota` | `/bin/ai_glass_ota` | wirelesscommon, wifimanager |
| `video` | `/bin/ai_glass_video` | RT Media, Eyesee MPP, libawion |
| `livestream` | `/bin/ai_glass_livestream` | RT Media, Eyesee MPP, RTSP, PDET, wifimanager |

## BSP configuration references

Paths below are relative to `SDK/TinaLinux 5.0/` in this repository.

- `ag_glass_app` in `device/config/chips/v821/configs/aiglass_fastboot/quick_config.json` enables kernel AG Link/AG UART and user-space applications.
- `openwrt/target/v821-aiglass_fastboot/defconfig` selects `ai-glass`, `ai-glass-lib` and all seven applications. The regular `v821-aiglass/defconfig` leaves `ai-glass` and RT Media disabled.
- `demo_video_in` in `device/config/chips/v821/configs/aiglass_fastboot/ramdisk_list.json` belongs to BSP `rt_media`.
- `demo_video_rtsp` and `demo_video_webrtc` under `low_power_app` are separate low-power demos outside this release.

In the full BSP, `device/` keeps the same path and the OpenWrt target maps to `openwrt/target/v821/v821-aiglass_fastboot`. Board patches stay outside the source release. The application source root remains `apps/`.

## Release contents

`make release` includes the full `apps/` tree and required prebuilt libraries, `Makefile`, `envsetup.sh`, `config.mk.example`, `VERSION`, the `scripts/` and `integration/` directories, and both languages of this manifest and the README.

Local configuration and generated `local.mk`, `build/`, `output/` and `dist/` stay outside the archive. The release script checks all entries and rejects symlinks.
