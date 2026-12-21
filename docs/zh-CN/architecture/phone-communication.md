# 手机与眼镜通信

[English](../../en/architecture/phone-communication.md) · **中文**

仓库里的[手机伴侣](../../../Application/mobile-app/README_CN.md)是 uni-app H5。当前可以在 Linux 主机上联调的路径为
**H5 → HTTP 桥接 → Unix socket → `lvgl-home` 的 C 服务**。手机发通知、传文件、投送草稿都走这条路径。
配对由 C 服务完成。换成设备环境后，手机如何发现眼镜、如何连上网络、谁提供 HTTP 入口需要另行集成。

## 先按通信双方选入口

| 通信双方 | 入口与协议 | 负责什么 |
| --- | --- | --- |
| 手机 H5 ↔ 常电 UI 服务 | `/api/host/rpc` → `data/bridge.sock` → [aiglass_phone.c](../../../Application/lvgl-home/aiglass_phone.c) | 手机协议 v2，配对、状态、消息和文件 |
| 主机调试页 ↔ 软件屏幕 | `/api/host/ui` → `ui.sock` → [main.c](../../../Application/host-debug/main.c) | 点击、按键、编辑和检查界面，画面另由 `/api/host/frame.png` 提供 |
| 眼镜服务 → 外部服务 | [aiglass_http.c](../../../Application/lvgl-home/aiglass_http.c) 发出 HTTP(S) 请求 | 对话、语音识别、翻译、文本浏览和下载 |
| JL ↔ 受控应用 `ai_glass_normal` | [main.c](../../../Application/aiglass-apps/apps/app/normal/main.c) 与 [normal.c](../../../Application/aiglass-apps/apps/app/normal/normal.c) 使用 AGLink | `AG_MODE_NORMAL` 为受控模式编号 5，注册系统信息处理并发出同步消息 |
| 受控应用 `ai_glass_download` ↔ 控制端及下载客户端 | [download.c](../../../Application/aiglass-apps/apps/app/download/download.c) | 通过 AGLink 协调 Wi-Fi AP 或 P2P，启动独立文件服务并同步访问地址 |

后两行属于[受控模式](runtime-modes.md#受控模式传输路径)。当前 H5 的配对和文件操作都由第一行处理。
整机方案中 JL7016 承担的蓝牙职责，与 H5 已实现的应用协议需要分别看待。

## 从手机页面追到 C 服务

1. [device.js](../../../Application/mobile-app/src/services/device.js) 创建全局设备服务，将快照同步到 Vue 响应式状态。
   [host-device.js](../../../Application/mobile-app/src/services/host-device.js) 实现查找、配对、轮询和文件传输。
   已绑定业务经 `rpc` 添加 `credential`，再由 `hostRPC` 向当前站点的 `/api/host/rpc` 发送 JSON。
2. [bridge.py](../../../Application/host-debug/bridge.py) 的 `do_POST` 校验来源、`X-Aiglass-Host: 1` 请求头、
   内容类型和 `RPC_OPS` 白名单。`unix_request` 每次打开一个本地连接，把请求编码成一行 UTF-8 JSON，
   以换行结束，读取一行响应并关闭连接。
3. [aiglass_phone.c](../../../Application/lvgl-home/aiglass_phone.c) 的 `ag_phone_thread` 用 `poll` 管理最多四个客户端。
   `process_line` 解析报文，`dispatch` 校验凭据并按 `op` 分派。文件操作由手机线程执行，
   需要显示的消息通过服务状态或结果队列交给 LVGL。
4. 返回时要同时检查 HTTP 状态和 JSON 的 `ok`。例如无效凭据可能收到 HTTP 200 和
   `{"ok":false,"code":-13}`，此时桥接已收到服务回复，业务请求被拒绝。

## 首次配对和后续重连

下图省略每次转发报文的 HTTP 桥接。眼镜侧的配对状态由
[aiglass_pairing.c](../../../Application/lvgl-home/aiglass_pairing.c) 维护。

```mermaid
sequenceDiagram
    participant H as 手机 H5
    participant C as C 手机协议服务
    participant V as 眼镜界面
    C-->>V: 本地状态提供设备标识和六位配对码
    H->>C: 查找设备 hello
    C-->>H: version、device_id、paired、capabilities
    Note over H,V: 用户核对标识并手动输入眼镜上的六位码
    H->>C: 再次 hello 核对设备标识
    H->>C: pair 提交六位码
    C-->>H: 保存绑定并返回 credential
    par 眼镜刷新
        V->>C: tick 读取 phone_paired
        V->>V: 进入菜单
    and 手机刷新
        H->>C: status 携带 credential
        C-->>H: 返回状态和能力
        H->>C: 分别请求三个目录的 list
    end
```

- **查找设备** 时，H5 向已有 HTTP 地址发送 `hello`。[配对页](../../../Application/mobile-app/src/pages/setup/index.vue)
  和眼镜都展示标识的前 8 位，提交配对码前 H5 再次核对完整编号。六位码只在眼镜本地显示，`hello` 不返回该码。
  这一步依赖网络已经可达，当前没有蓝牙扫描或 Wi-Fi 配网流程。
- **绑定后**，每个服务实例保留一份有效凭据。眼镜在数据根目录的 `.phone-binding.json` 保存设备标识和凭据。
  手机在当前站点的 `v821-companion.host.v1` 下保存绑定，换浏览器或端口可能读不到旧凭据。
- **判断在线状态时**，H5 和眼镜各有自己的计时。H5 启动后尝试用已有绑定连接。启用连接时，`device.tick` 约每 350 ms 调度一次，
  其中 `refresh` 约每 3 秒请求 `status`，核对设备标识后并行更新三个目录。
  眼镜根据绑定和最近 15 秒内的有效通信判断在线。单个 socket 的 30 秒空闲超时独立计算。
- **网络断开后**，手机显示离线并保留绑定。解绑撤销旧凭据，保留已有文件。
  手机若遗失凭据，可从眼镜的“手机互联 → 设备配对”解除旧绑定后重新配对。

## 消息和文件何时算完成

| 操作 | 成功响应表示什么 | 后续发生什么 |
| --- | --- | --- |
| `notify` | 消息已入队，服务更新最新消息和序号 | LVGL 的 `tick` 刷新底部消息，队列满时手机收到 `-EAGAIN` |
| `input` | 聊天或翻译草稿已入队 | `receive_result` 根据 `target` 切页并填入草稿，用户在眼镜点击“发送”才会触发[对外 HTTP 请求](lvgl-home.md#跟一次文本对话) |
| `navigation` | 导航文字、速度和里程写入共享状态 | 界面周期性读取，当前 H5 的速度和里程填 0 |
| `put` / `get` | 完成当前块，响应给出下一偏移量和 `final` | 上传末块发布文件，下载完成后手机通过 [blob-store.js](../../../Application/mobile-app/src/services/blob-store.js) 保存内容 |

以手机上传 6000 字节的文件为例，第一块从 `offset=0` 写入 4096 字节，第二块使用返回的
`offset=4096` 写入剩余 1904 字节并设置 `final=true`。`data_hex` 采用十六进制，偏移量按原始字节计算。
服务先写 `inbox/.incoming-<文件名>.part`，末块同步后通过 `linkat` 发布，遇到同名文件会失败。
暂停后从已确认的偏移继续，失败重试从头开始。`abort_put` 只清理未完成上传。下载期间请保持源文件不变。

单个文件上限 32 MiB，每个目录最多列出 32 项。完整字段、长度限制和命令行示例见
[手机通信协议 v2](../../../Application/lvgl-home/README_CN.md#手机通信协议-v2)。断点恢复细节见
[主机模拟器的文件与传输](host-simulator.md#9-文件与传输)。

## 接入目标设备还缺哪些环节

下面是可选接入方式。仓库的 `bridge.py` 仅用于主机回环联调，`main.c` 也明确关闭了手机 TCP 端口。

| 客户端 | 可复用的部分 | 集成方需要补齐的部分 |
| --- | --- | --- |
| 保留 H5 | 现有页面、`hostRPC` 请求语义、C 服务的 Unix socket | 提供设备发现和网络连接、H5 可访问的业务网关及传输保护。网关需满足本地同 UID 检查，保留同源业务路径或调整客户端地址，避免对外开放调试接口 |
| 可直接使用 TCP 的客户端 | C 服务可选的 IPv4 TCP 监听和逐行 JSON 协议，参考 [phone_client.py](../../../Application/lvgl-home/tools/phone_client.py) | 实现客户端和地址发现，显式配置 `AIGLASS_PHONE_PORT`、`AIGLASS_PHONE_BIND` 与至少 16 字节的 `AIGLASS_PHONE_TOKEN`。每条请求都带 `token`，业务请求另带绑定凭据 |

原生 TCP 默认关闭，默认绑定地址为 `127.0.0.1`，协议自身使用明文。跨网连接需另配受保护的通道。
当前 `capabilities` 中 `media_control` 和 `wifi_provisioning` 均为 `false`。仅接通网络仍缺少手机遥控拍摄和配网指令。

## 联调时如何定位

- `GET /api/host/health` 经业务 socket 执行 `hello`。它能帮助确认桥接与 C 服务互通，配对情况还要看带凭据的 `status`。
- 能点击预览画面但手机离线时，分别检查 `ui.sock` 和 `data/bridge.sock`，再核对浏览器站点和绑定。
- 消息已送达但没有 AI 回复时，先看草稿是否已在眼镜端确认，再检查 `AIGLASS_CHAT_URL` 和服务返回值。
- 要增加新操作时，同步修改 H5 调用、`RPC_OPS`、C 端 `dispatch` 和协议说明。测试入口见
  [原生用例](../../../Application/host-debug/tests/test_native.py)和[浏览器用例](../../../Application/host-debug/tests/host.spec.js)。

返回[架构导读](README.md) · [主机调试链路](host-simulator.md#从浏览器跟到-c-代码) · [LVGL 界面与服务](lvgl-home.md)
