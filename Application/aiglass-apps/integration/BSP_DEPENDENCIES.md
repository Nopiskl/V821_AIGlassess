# BSP dependencies

**English** · [中文](BSP_DEPENDENCIES_CN.md)

The standalone build compiles the local `apps/` tree. It reads no sources from BSP `platform/allwinner/eyesee-apps/demo_ai_glass` and needs no symlinks to BSP `device/`, `platform/` or `openwrt/package/`.

It consumes these artifacts under `AIGLASS_BSP_ROOT`.

- `out/v821/<board>/openwrt/staging_dir/toolchain` supplies the RISC-V musl cross-toolchain.
- `out/v821/<board>/openwrt/staging_dir/target` supplies wireless, RT Media, Eyesee MPP, RTSP and PDET headers and libraries.
- `out/v821/kernel/build/user_headers` supplies kernel UAPI including AGLink.

`make -C Application ...` defaults to `aiglass_fastboot`. Set `AIGLASS_BSP_ROOT` to a full Tina V821 BSP. The repository's `SDK/TinaLinux 5.0` provides board patches only.

`make bsp-prepare` builds these dependencies independently of the BSP's `demo_ai_glass`. If the artifacts already exist, run `make doctor` before compiling. `scripts/bsp-package.sh` includes wirelesscommon, wifimanager, libawion, libcedarc, person_detection, motion_detection, RT Media, Eyesee MPP and RTSP to match the application Makefiles.

## Firmware integration

To install the standalone overlay, run `make install DESTDIR=/absolute/path/to/rootfs` on the expanded rootfs after BSP package installation and before building the final image. This order avoids later package overwrites.

To use the BSP's native `ai-glass` OpenWrt package instead, first save any BSP source edits. **The copy overwrites matching files.** Run from this repository's root with the board patches already applied to the full BSP.

```bash
export AIGLASS_BSP_ROOT=/absolute/path/to/tina-v821-release
test -f "$AIGLASS_BSP_ROOT/build/envsetup.sh" && \
    test -d "$AIGLASS_BSP_ROOT/platform/allwinner/eyesee-apps/demo_ai_glass" && \
    cp -a Application/aiglass-apps/apps/. \
        "$AIGLASS_BSP_ROOT/platform/allwinner/eyesee-apps/demo_ai_glass/"
```

Load the BSP environment, run `lunch v821-aiglass_fastboot-tina`, then clean and rebuild the native `ai-glass` package and firmware. The fastboot `defconfig` selects `ai-glass`, `ai-glass-lib` and all seven applications. Use the existing package and rules supplied by the BSP.

These builds have independent source trees. Repeat the copy when updating the BSP's version.

## Runtime dependencies

The optional `media` library reuses the video program's RT Media, MPP and AGLink dependencies. It provides a [controlled media API](CONTROLLED_MEDIA.md) without a UI executable.

`make package` includes `ai_glass_*`, `libaglink.so`, `log_handle.sh`, `rtc_init.sh` and `v821-mode.sh`. BSP firmware and OpenWrt supply other runtime libraries.

Dependencies such as `wirelesscommon` and `wifimanager` generally ship as shared objects. Source archives reject symlinks. The target firmware resolves ELF runtime dependencies. A fully static build requires static archives for every direct and transitive dependency, plus a review of licensing and link order.
