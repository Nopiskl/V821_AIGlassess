# V821 AI 眼镜架构导读

[English](../../en/architecture/README.md) · **中文**

读代码时先看**谁发起操作、哪个进程持有硬件**。例如，眼镜界面上的拍照按钮经过
`lvgl-home` 调用 Linux MPP。JL 触发的快速拍照则由 E907 侧提前执行，Linux 的
`ai_glass_photo` 负责收尾。两个入口分别属于两种互斥的设备运行模式。

第一次接触项目，可以按[主机联调说明](../../../Application/host-debug/README_CN.md)启动预览，
在浏览器内完成配对，从手机伴侣页面发送一条通知。观察眼镜底部的消息区，再对照[手机请求路径](phone-communication.md#从手机页面追到-c-服务)
跟读源码。这个例子只需要 Linux 主机和浏览器，无需开发板或外部 AI 服务。

## 从开发任务找到入口

| 想弄清的问题 | 先读哪篇 | 从哪里开始跟代码 |
| --- | --- | --- |
| 谁决定启动哪个程序，为什么相机会冲突？ | [V821 运行模式](runtime-modes.md) | [v821-mode.sh](../../../Application/aiglass-apps/apps/files/v821-mode.sh) |
| 界面如何切页、发请求和显示结果？ | [LVGL 界面与服务](lvgl-home.md) | [aiglass_home.c](../../../Application/lvgl-home/aiglass_home.c) 的 `on_action` 和 `tick` |
| 浏览器里的眼镜画面从哪里来？ | [Linux 主机模拟器](host-simulator.md#从浏览器跟到-c-代码) | [host.py](../../../Application/host-debug/host.py) 的 `run` |
| 手机怎样配对、发文字、传文件？ | [手机与眼镜通信](phone-communication.md) | [device.js](../../../Application/mobile-app/src/services/device.js) 和 [aiglass_phone.c](../../../Application/lvgl-home/aiglass_phone.c) |
| JL 如何控制录像、录音和关机？ | [AGLink 协议与时序](../../../Application/aiglass-apps/integration/AGLINK_PROTOCOL_CN.md) | [受控应用源码清单](../../../Application/aiglass-apps/MANIFEST_CN.md) |

## 系统分工

下图中，`v821-mode.sh` 的两个分支表示不同的启动选择。虚线表示主机联调时复用源码。
JL7016 是外部控制芯片，E907 是 V821 内部运行 RTOS 的处理器，Linux 应用通过驱动与 E907 通信。

```mermaid
flowchart TB
    Boot["V821 板级启动服务"] --> Script["v821-mode.sh"]
    Script -->|ui| Host["LVGL 显示宿主"]
    Host --> Home["lvgl-home 界面和服务"]
    Home -->|设备端| Local["mpp-media 本地采集与编码"]
    Home --> HTTP["外部 HTTP 服务"]
    Script -->|controlled| Apps["选定的 ai_glass_* 应用"]
    JL["外部 JL7016 控制端"] <-->|UART| E907["V821 内部 E907 / RTOS"]
    E907 <-->|RPBuf| Linux["Linux 驱动与 libaglink"]
    Linux <-->|AGLink| Apps
    Sim["Linux 主机上的 aiglass-host"] -.->|复用| Home
    Phone["mobile-app H5"] <-->|HTTP| Bridge["主机 bridge.py"]
    Bridge <-->|Unix socket| Sim
```

- **常电 UI** 由集成方提供显示宿主，负责 LVGL 时钟、显示驱动、输入和事件循环。`lvgl-home` 提供页面、
  手机协议和业务服务。常驻的是界面，摄像头和音频输入按任务启停。
- **JL 主控受控模式** 由外部控制端发起操作。以 fastboot 参考配置为例，
  [E907 入口](../../../SDK/TinaLinux%205.0/rtos/lichee/rtos/projects/v821_e907/aiglass_fastboot/src/main.c)
  初始化 UART 转发、获取模式并写入 RTC。板级启动服务负责把选定模式传给脚本。
  Linux 应用通过 `libaglink` 收发命令和数据。串口配置、各模式编号与收尾时序见
  [受控模式传输路径](runtime-modes.md#受控模式传输路径)和 [AGLink 模式表](../../../Application/aiglass-apps/integration/AGLINK_PROTOCOL_CN.md#3-模式选择与-v821-应用)。
- **Linux 主机联调** 在开发机上运行常电 UI 的共用 C 代码。`host-debug` 提供软件屏幕、
  模拟输入和 H5 桥接，硬件操作返回不支持。它独立于设备启动流程。

## 同一需求在不同模式下走哪条路

| 需求 | 常电 UI | JL 主控受控模式 |
| --- | --- | --- |
| 拍照 | `AG_PHOTO` 经本地媒体接口请求 JPEG | fastboot 拍照，Linux photo 应用等待收尾命令 |
| 录像与声音 | 本地视频编码，可选本地音频输入 | RT Media 视频管线，控制端通过 AGLink 提供音频 |
| 文件传输 | 手机协议 `list`、`get`、`put`，或眼镜主动发起 HTTP 下载 | `ai_glass_download` 有独立的启动与通信流程 |
| 操作完成 | 服务返回结果，界面继续运行 | 按操作协议收尾并与控制端协调关机 |

选择媒体库时也要区分角色。常电 UI 调用 [`libv821_mpp_media.a`](../../../Application/mpp-media/README_CN.md) 的
`vm_media_*` 接口。需要在自己的受控进程中集成媒体操作时，才考虑
[`libaiglass_media.a`](../../../Application/aiglass-apps/integration/CONTROLLED_MEDIA_CN.md)。
两个库涉及不同的音频来源、命令和电源管理约定。

[角色锁和媒体锁](../../../Application/aiglass-apps/apps/src/misc/media_owner.h)只能协调遵守约定的 Linux 进程。
切换角色还要核对固件中摄像头、ISP 和编码器的
所有权，尤其是 E907 是否已预启动 RT Media。详见[启动入口与资源约束](runtime-modes.md#v821-启动入口)。

## 板级配置从哪里查

[SDK 目录](../../../SDK/TinaLinux%205.0/)提供配置和补丁，完整的 Tina V821 板级支持包（BSP）需另备。
排查受控应用启动问题时，以 `aiglass_fastboot` 为例，可以依次核对三处配置。

| 层次 | 参考文件 | 检查内容 |
| --- | --- | --- |
| E907 固件 | [RTOS defconfig](../../../SDK/TinaLinux%205.0/rtos/lichee/rtos/projects/v821_e907/aiglass_fastboot/defconfig) | UART 转发是否启用、串口编号是否与硬件走线一致 |
| Linux 内核 | [设备树 board.dts](../../../SDK/TinaLinux%205.0/device/config/chips/v821/configs/aiglass_fastboot/linux-5.4-ansc/board.dts) | `rpbuf_aglink` 节点及其引用的 RPBuf 控制器 |
| 用户空间 | [OpenWrt defconfig](../../../SDK/TinaLinux%205.0/openwrt/target/v821-aiglass_fastboot/defconfig) | 固件是否选入 `ai-glass`、`ai-glass-lib` 及对应的子应用 |

固件选包决定镜像包含哪些程序，板级启动服务决定本次运行哪个程序。仓库提供 V821 侧代码，
JL 端协议实现需要另行对接。

## 构建产物与依赖

| 构建入口 | 得到什么 | 构建或使用条件 |
| --- | --- | --- |
| [host-debug](../../../Application/host-debug/README_CN.md) 的 `host.py build` | 原生 `aiglass-host` 和手机 H5 静态资源 | Linux 主机依赖，预览时用 `host.py run` |
| [Application/Makefile](../../../Application/Makefile) 的 `local-media` | 常电模式的本地媒体静态库和头文件 | 完整 Tina V821 BSP、集成 `lvgl-home` 的显示宿主 |
| 同一 Makefile 的 `all` | 七个独立受控应用、AGLink 及可选受控媒体库 | [BSP 与工具链](../../../Application/aiglass-apps/integration/BSP_DEPENDENCIES_CN.md)、控制端与启动服务适配 |

[眼镜硬件设计](../../../Hardware/V821_ai_glasses/)与[测试板资料](../../../Hardware/AI_glass_avaota_suit/)分开维护。
设备端的链接要求见[运行模式说明](runtime-modes.md#构建与链接)。各模块的配置和使用说明见[项目文档索引](../README.md)。
