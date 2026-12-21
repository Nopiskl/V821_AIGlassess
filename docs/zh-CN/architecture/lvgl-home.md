# LVGL 界面与服务

[English](../../en/architecture/lvgl-home.md) · **中文**

[`Application/lvgl-home`](../../../Application/lvgl-home/) 是常电 UI 的界面和服务模块。
显示宿主负责启动 LVGL 8.3/8.4、注册显示与输入设备、推进时钟并调用 `lv_timer_handler`。
模块从一个 LVGL 父对象开始创建视图，默认尺寸为 `640 × 480`。
可运行的主机宿主示例见 [main.c](../../../Application/host-debug/main.c)，板端需要集成方提供显示宿主。

## 界面线程与两个服务线程

```mermaid
flowchart TB
    View["LVGL 线程 · on_action"] -->|submit| Jobs["任务队列 · 8 项"]
    Jobs --> Worker["工作线程 · worker_thread"]
    Worker -->|任务结果| Results["结果队列 · 16 项"]
    Worker --> Status
    Phone["手机线程 · ag_phone_thread"] -->|消息事件| Results
    Phone --> Status["共享状态 · ag_status_t"]
    Results -->|poll| Tick["LVGL 线程 · tick"]
    Status -->|status| Tick
```

图中的 `on_action` 和 `tick` 在同一个 LVGL 线程上执行。只有这个线程操作界面对象。
工作线程串行执行界面提交的耗时任务，独占媒体句柄。
手机线程独立处理套接字、配对、文件分块和消息。两条后台路径都能把变化交给界面。
MPP 后端可在内部另开采集线程。

对外接口定义在 [aiglass_home.h](../../../Application/lvgl-home/aiglass_home.h) 和
[aiglass_services.h](../../../Application/lvgl-home/aiglass_services.h)。
队列、锁、文件描述符、媒体句柄等实现细节集中在
[aiglass_internal.h](../../../Application/lvgl-home/aiglass_internal.h)。宿主通过 `ag_services_t *` 访问服务。

## 界面语言

配对页和设置页都提供界面语言切换。`ACT_UI_LANGUAGE` 更新当前视图、固定标签和重绘标记。
`ag_services_save_language` 在服务数据目录保存 `.ui-language`，不占用手机可见目录。
文件缺失或内容无效时默认使用英语。翻译页的目标语言保存在 `target_language`，独立于界面设置。

## 创建和销毁

1. 宿主初始化 LVGL 后，在界面线程调用 `aiglass_home_create_with_config`，保存返回的 `view`。
   `aiglass_home_create` 使用默认配置。`aiglass_home_show` 会另建并加载屏幕，返回的是屏幕对象。
   后续需要调用 `aiglass_home_open`、`aiglass_home_key` 或 `aiglass_home_group` 时，请使用创建接口返回的 `view`。
2. 服务配置由 `ag_services_config_init` 从 `AIGLASS_*` 读取。`ag_services_open` 在允许硬件访问时获取角色锁，
   准备私有数据目录和 `notes/`、`media/`、`inbox/`，初始化配对与监听端点，创建工作线程和手机线程。
3. 视图读取初始状态。服务可用且未绑定时进入配对页，已绑定时进入菜单。若内部创建服务失败，
   菜单仍可能显示，底部会提示错误。因此能看到菜单只说明界面已经创建。
4. `lv_obj_del(view)` 触发 `destroy`，删除视图定时器、关闭自管输入、释放焦点组。
   服务的关闭责任由创建时的配置决定。

| 传入的配置 | 服务所有者 | 删除视图时的处理 |
| --- | --- | --- |
| 省略 `.services`，可提供 `.services_config` | 视图 | 调用 `ag_services_close`，等待后台线程退出 |
| 显式传入 `.services`，如主机入口所做 | 宿主 | 视图只请求取消未完成的任务，宿主随后关闭服务 |

关闭服务会设置停止标记、唤醒等待者并等待两个线程结束。媒体由工作线程退出前关闭。
具体初始化示例与 LVGL 编译选项见[接入已有 LVGL 程序](../../../Application/lvgl-home/README_CN.md#接入已有-lvgl-程序)。

## 页面从点击到重绘

[aiglass_home.c](../../../Application/lvgl-home/aiglass_home.c) 将每个视图的 `ui_state_t` 存在根对象的
`user_data` 中。顶部状态、通知、返回按钮和底部提示随根对象保留。16 个逻辑页面共用一个
`body` 容器，当前页、最多 16 项的返回历史、草稿、文件选择和请求编号由 `ui_state_t` 保存。

1. 按钮通过 `binding_t` 关联动作和参数。`on_action` 处理 `ACT_*` 界面动作。
   打开页面走 `navigate`，发送文字等业务操作才通过 `submit` 转成 `AG_*` 任务。
2. `navigate` 更新当前页并设置 `rebuild`。直到下一次允许重绘的 `tick`，旧控件才会被替换。
   因此 `aiglass_home_page` 可能先返回新页编号，画面随后才更新。
3. `tick` 每 50 ms 读取可选的 evdev 输入，比较配对状态和通知序号，最多取出四条结果。
   模态编辑器打开时推迟页面重建，直到请求关闭编辑器。时钟和动态状态约每秒刷新一次。
4. `render_page` 清理焦点组和 `body` 子对象，重置控件指针，调用当前页的 `make_*` 函数重建内容。
   需要跨页保存的数据应放进视图状态或服务，旧子控件指针在此后失效。

键盘或编码器可接入 `aiglass_home_group`，也可通过 `aiglass_home_key` 转发按键。
若模块直接读取 evdev，应避免宿主重复读取同一设备。
[小游戏](../../../Application/lvgl-home/aiglass_game.c) 使用独立的 40 ms LVGL 定时器，删除游戏对象时一起释放。
页面尺寸与布局约束见[布局说明](../../../Application/lvgl-home/docs/layout_CN.md)。

## 跟一次文本对话

以按下“发送”为例，分别在 [界面](../../../Application/lvgl-home/aiglass_home.c)、
[任务调度](../../../Application/lvgl-home/aiglass_services.c)和 [HTTP 客户端](../../../Application/lvgl-home/aiglass_http.c)
中跟踪同一个请求编号。

```mermaid
sequenceDiagram
    participant UI as LVGL 线程
    participant S as 服务队列
    participant W as 工作线程
    participant API as 对话服务
    UI->>S: 提交 AG_CHAT
    S-->>UI: 返回非零 id
    W->>S: 取出 ag_job_t
    W->>API: chat_request 发送请求
    API-->>W: 返回完整 JSON 响应
    W->>S: ag_publish 写入结果
    UI->>S: ag_services_poll
    S-->>UI: 返回同一 id 的结果
    UI->>UI: 更新对话并请求重绘
```

`ACT_SEND` 提交 `AG_CHAT` 后，视图把编号记入 `pending_id`。工作线程按
`execute_job → ag_http_job → chat_request` 调用对话接口。等待期间可以切页。
响应回来时，`receive_result` 先更新对话缓存，只有当前仍在聊天页才请求重绘该页。

这里有三种不同的交互方式。

| 方式 | 代码约定 | 对开发的影响 |
| --- | --- | --- |
| 提交任务 | `ag_services_submit` 复制文本和参数，返回非零编号。返回 0 时查看 `errno` | 服务有 8 个队列槽位，当前视图用 `pending_id` 限制为一个未完成请求 |
| 消费结果 | `ag_services_poll` 取走一条 `ag_result_t`，`code` 为 0 或负 errno | 每个服务只能有一个消费者。`receive_result` 忽略与当前请求不匹配的非零编号 |
| 读取快照 | `ag_services_status` 在锁内复制 `ag_status_t`，不消耗结果 | 适合反复读取绑定、在线、录制状态、导航和最新通知 |

`id == 0` 的结果表示主动事件，例如手机输入或后端请求停止录制。结果队列满时，
`ag_publish` 对带编号的结果等待空位，对无编号事件可能直接丢弃。
手机 `notify` 和 `input` 使用单独的 `enqueue_message`，满时向手机返回 `-EAGAIN`。
添加第二个轮询者会取走界面正在等待的结果，可能导致 `pending_id` 一直无法清零。

## 服务层的几个关键分支

| 入口 | 工作过程 | 界面需要注意什么 |
| --- | --- | --- |
| `AG_CHAT`、`AG_TRANSLATE` | `chat_request` 向 `AIGLASS_CHAT_URL` 发出非流式请求 | 普通对话保留最近四轮成功问答，翻译独立于对话历史。页面上显示的文字单独保存在视图中 |
| `AG_VOICE_CHAT`、`AG_VOICE_TRANSLATE` | `speech_request` 先采集临时 WAV，默认 4 秒，再向 `AIGLASS_ASR_URL` 请求识别，最后调用 `chat_request` | 连续字幕在上一段成功返回后至少等 250 ms 再提交下一段，段间有采集和请求间隔 |
| `AG_BROWSE`、`AG_DOWNLOAD` | `fetch_document` 提取网页文字或将下载内容写到收件箱 | 眼镜主动访问 HTTP 地址。手机向眼镜上传文件走[手机协议](phone-communication.md) |
| `AG_READ_FILE`、`AG_WRITE_NOTE` | 服务通过目录描述符访问文件，`ag_write_note` 先写临时文件再发布 | 界面保存笔记允许替换同名文件，手机 `note` 只允许新建 |
| `AG_PHOTO`、`AG_AUDIO_START`、`AG_VIDEO_START` | [aiglass_media.c](../../../Application/lvgl-home/aiglass_media.c) 的 `ensure_media` 按需打开 `vm_media` | 媒体忙时返回 `-EBUSY`。主机关闭硬件访问，相关操作返回 `-ENOTSUP` |

**判断录像是否仍在进行**要看 `media_active`。`AG_VIDEO_START` 成功只说明录制已经启动。此时
`pending_id` 可以清零，`media_active` 仍为真。界面可提交 `AG_MEDIA_STOP`，工作线程也会通过
`ag_service_media_poll` 检查后端的停止请求。MPP 的 `AI` 在这里指音频输入，配置见
[本地媒体后端](../../../Application/mpp-media/README_CN.md)。

**请求取消需要工作线程配合**。`ag_services_cancel` 记录要取消的编号，界面等对应结果到达后再释放
`pending_id`。HTTP 进度回调和语音采集循环可检查取消状态，同步 JPEG 调用则需要等待驱动返回。
若有请求在途时用户要求停止录制，`stop_after_cancel` 会让界面先取消该请求，再检查是否仍需停止录制。
耗时 HTTP 请求也会推迟同一工作线程上的媒体轮询和状态采样。

## 修改功能时的检查点

- 新增页面时，同时检查 `aiglass_page_t`、`titles`、导航入口、`render_page`、主机 `control` 的页码范围
  以及[调试页](../../../Application/host-debug/web/app.js)中的 `englishNames`、`chineseNames` 顺序。
  验证返回、编辑器关闭和反复进出页面时的焦点与定时器。
- 新增任务时，检查 `ag_services_submit` 的枚举范围、`execute_job`、取消和错误路径，再处理
  `receive_result`。网络报文约定见 [HTTP 服务约定](../../../Application/lvgl-home/README_CN.md#http-服务约定)。
- 主机回归可参考 [test_native.py](../../../Application/host-debug/tests/test_native.py) 的
  `test_07_page_lifecycles_and_frames` 和 `test_08_http_text_translation_browser_and_download`。

返回[架构导读](README.md) · [主机模拟器的线程模型](host-simulator.md#5-线程与任务模型)
