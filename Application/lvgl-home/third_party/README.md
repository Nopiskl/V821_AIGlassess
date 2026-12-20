# Third-party code and font sources

**English** · [中文](README_CN.md)

| Content | Version and source | License |
| --- | --- | --- |
| `cJSON.c` and `cJSON.h` | Unmodified [DaveGamble/cJSON v1.7.19](https://github.com/DaveGamble/cJSON/tree/v1.7.19) | [MIT](cJSON-LICENSE) |
| `../fonts/aiglass_font_16.c` | [Noto Sans CJK SC](https://github.com/notofonts/noto-cjk) 2.004, converted by this module's generator. Copyright 2014–2021 Adobe | [SIL Open Font License 1.1](../fonts/OFL.txt) |

The device host supplies LVGL and libcurl. The repository provides the always-on `mpp-media` interface. The target V821 BSP supplies MPP development headers and runtime libraries.

Host builds pin LVGL v8.3.11 sources and curl 8.10.1 headers and use the system libcurl runtime. [dependencies.json](../../host-debug/dependencies.json) records versions, URLs and SHA-256 digests.
