# Project documentation

**English** · [中文](../zh-CN/README.md)

Start with the architecture guides to see how the system fits together. The build instructions and API references live alongside the components they describe.

## Architecture

| Guide | What it covers |
| --- | --- |
| [Architecture overview](architecture/README.md) | Where to start reading code, device roles, host development and build outputs |
| [V821 runtime modes](architecture/runtime-modes.md) | Always-on UI, JL control, resource ownership, startup and firmware |
| [LVGL UI and services](architecture/lvgl-home.md) | Display host, page lifecycle, asynchronous work, HTTP and local media |
| [Phone communication](architecture/phone-communication.md) | H5 calls into C, pairing, messages, files and device integration |
| [Linux host simulator](architecture/host-simulator.md) | Shared code, build and processes, threads, display, input, communication, pairing, storage and tests |

## Development and deployment

| Module | Documentation |
| --- | --- |
| Linux host | [Setup, build, remote preview and tests](../../Application/host-debug/README.md) |
| Glasses UI | [Integration, configuration and phone protocol](../../Application/lvgl-home/README.md) · [Display layout](../../Application/lvgl-home/docs/layout.md) |
| Phone companion | [uni-app H5 development and testing](../../Application/mobile-app/README.md) · [Assets](../../Application/mobile-app/docs/ASSETS.md) |
| Local media | [MPP API, resources and audio configuration](../../Application/mpp-media/README.md) |
| JL-controlled applications | [Build, deployment and packaging](../../Application/aiglass-apps/README.md) · [Source manifest](../../Application/aiglass-apps/MANIFEST.md) |

## Controller integration

These guides ship with `aiglass-apps` in its `integration` directory.

| Guide | What it covers |
| --- | --- |
| [AGLink protocol](../../Application/aiglass-apps/integration/AGLINK_PROTOCOL.md) | Transport, commands, payloads and completion sequences |
| [Controlled media API](../../Application/aiglass-apps/integration/CONTROLLED_MEDIA.md) | `libaiglass_media` calls, state and ownership |
| [Choosing a media API](../../Application/aiglass-apps/integration/LVGL_MEDIA.md) | Local vs. controller-driven media operations |
| [BSP dependencies](../../Application/aiglass-apps/integration/BSP_DEPENDENCIES.md) | Tina V821 BSP, toolchain and libraries |

## Illustrations

| Resource | Files |
| --- | --- |
| System architecture in English | [PNG](images/system-architecture.png) · [SVG](images/system-architecture.svg) |
| System architecture in Chinese | [PNG](../zh-CN/images/system-architecture.png) · [SVG](../zh-CN/images/system-architecture.svg) |
| Host preview | [English](images/simulator-preview.png) · [Chinese](../zh-CN/images/simulator-preview.png) |

The diagrams present the system design. Consult the module guides for implementation details.
Regenerate the corresponding README PNG when changing either SVG. Keep text as vector outlines so the diagrams render without system fonts, scripts or external resources.
