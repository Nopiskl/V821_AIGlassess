# AIGlass applications

**English** · [中文](README_CN.md)

These Linux programs and the AGLink library run with JL in control and the V821 display off. They cover normal operation, photos, audio recording, downloads, OTA, video and live streaming. The always-on UI uses a separate local MPP backend. See [runtime modes](../../docs/en/architecture/runtime-modes.md) and the [V821 AGLink protocol](integration/AGLINK_PROTOCOL.md). Integrators supply the matching JL implementation.

## Build

Use a full Tina V821 BSP, RISC-V musl toolchain and BSP development libraries. Choose a BSP path without spaces. `SDK/TinaLinux 5.0` contains board patches.

Run these commands from the repository root. The default board here is `aiglass_fastboot`.

```bash
export AIGLASS_BSP_ROOT=/path/to/tina-v821-release

make -C Application check
make -C Application all
make -C Application package
```

Replace `all` with `normal`, `photo`, `audio`, `download`, `ota`, `video` or `livestream` for one program.

The `media` target builds the optional [controlled media C API](integration/CONTROLLED_MEDIA.md), `libaiglass_media.a`, for custom hosts. `all` includes it. Always-on LVGL links `Application/mpp-media` separately.

For initial dependencies run `make -C Application bsp-prepare`. It calls `lunch` and updates BSP configuration. If you already selected the board, use `make -C Application bsp-deps`.

## Configuration

Copy `config.mk.example` to `local.mk` to keep machine-specific settings.

| Variable | Purpose |
| --- | --- |
| `AIGLASS_LANG` | Build and release messages. Choose `en` (default) or `zh` for Chinese. |
| `AIGLASS_BSP_ROOT` | Full BSP path |
| `AIGLASS_BOARD` | Target board |
| `AIGLASS_JOBS` | Parallel build jobs |
| `AIGLASS_BUILD_DIR` | Build directory |
| `AIGLASS_OUTPUT_DIR` | Output directory |
| `AIGLASS_STRIP_OUTPUT` | Set to `0` to retain debug symbols |

Running `make` directly here defaults to board `aiglass` and the parent directory as the BSP root. Enable `ai-glass` and RT Media for that board. Run `distclean` before switching boards or keep separate build and output trees.

## Outputs

Paths are relative to this directory.

| Path | Contents |
| --- | --- |
| `build/` | Build copies, headers and libraries |
| `output/rootfs/` | `bin/ai_glass_*`, `lib/libaglink.so` and `etc/media/*.sh` |
| `output/dev/` | `ag_media.h`, `libaiglass_media.a` and BSP linker flags for custom controlled hosts |
| `output/aiglass-apps-v821-<board>.tar.gz` | Rootfs overlay |
| `dist/aiglass-apps-<version>.tar.gz` | Source release with companion SHA-256 file |

The BSP supplies wireless, MPP and RT Media runtime libraries. Board startup must pass the role and decoded mode to `etc/media/v821-mode.sh`. The corresponding firmware supplies startup integration and the JL implementation.

## Installation and release

```bash
make -C Application install DESTDIR=/path/to/rootfs
make -C Application release
make -C Application clean
```

`install` reuses existing outputs. Rebuild after source changes, then install after the BSP generates its rootfs and before image packaging. The release reads `VERSION` unless overridden by `AIGLASS_RELEASE_VERSION`.

`clean` removes the build tree. `distclean` also removes output. `release-clean` removes source packages. See `make -C Application help` for all commands.

## References

- [Components and dependencies](MANIFEST.md)
- [BSP integration](integration/BSP_DEPENDENCIES.md)
