# DSH 原生输入框控件

来源：DSH 0.2.2-rc.5，MIT，`dsh-client-ui-model-selection` 的 ModelSelect、`dsh-client-ui-permission-presets` 的 PermissionSelect 及配套 CSS/中文文案。以及 `dsh-client-ui-attachment` 的 ComposerAttachments、AttachmentRail、FileCard、DropOverlay。React、ReactDOM 和 UI primitives 使用宿主实例。

`build.cjs` 用 esbuild 0.25.12 将展示层内联到 client/index.js 的 VENDORED 区段，适配现有单文件 ModuleLoader。clsx 的本地替换仅处理这些组件实际使用的字符串/布尔值参数。运行时没有归档、临时目录或 esbuild 依赖。

从仓库根执行：

```sh
node plugins/pa-desktop-ui/vendor/dsh-composer/build.cjs /path/to/esbuild/lib/main.js
```

业务适配留在 PermissionControl / ModelControl：权限使用 PA 账号级 permission API；模型目录和选择经 Gateway 访问独立内核的原生 llm/agent.model，选择记录在 PA Session 中。没有创建 Desktop 普通会话，也不修改宿主默认模型。

当前只提供 PA 已有的“仅可查看 / 工作区内修改 / 完全权限”。没有照搬 DSH 的 Auto review 文案，因为 PA 的 auto 模式尚不等价于原生逐调用模型审查。

“+”与单独输入“/”打开扩展面板：文件复用附件选择与上传入口，权限和模型通过 openSignal 打开同一原生选择器。按 Escape 或点外侧关闭；不注册或执行宿主 slash 命令。

附件适配：拖拽监听与 DropOverlay portal 限定在 PA 对话区域，阻止文件拖拽冒泡到宿主；仅接受外部 File，不解析宿主私有拖拽 token。图片使用原生缩略图与灯箱，文件使用原生上传卡片。上传仍经 PA Gateway，限制遵循现有 8 个 / 每个 10MB，失败可重试，移除和卸载释放本地预览 URL。

消息附件：MessageFile 从 DSH chat/UserContent 的文件分支提取，沿用原生 FileTypeIcon、扩展名、大小和 CSS；改为 button 接 PA 下载。MessageImage 沿用原生图片框及 ImageLightbox，PA 负责校验并懒加载 Blob URL；宿主私有拖拽改为普通 img。两个消息组件追加现有气泡阴影。删除旧自建卡片、图标映射和灯箱。
