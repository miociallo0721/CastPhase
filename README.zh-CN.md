<p align="center"><img src="assets/logo.svg" width="68" alt=""></p>
<h1 align="center">CastPhase</h1>
<p align="center"><strong>Your screen. Your commentary. In sync.</strong></p>
<p align="center"><a href="https://github.com/miociallo0721/CastPhase/releases/latest/download/CastPhase.zip"><strong>下载 CastPhase.zip</strong></a> · <a href="README.md">English</a> · <a href="CHANGELOG.md">更新记录</a></p>

在一个平台看高清画面，在另一个平台听喜欢的解说。CastPhase 是一款 Chromium 浏览器扩展，通过两路直播共有的背景声来对齐进度。即使解说语言不同，观众的欢呼、裁判的哨声或赛车的换挡声也能成为同步依据。

<img align="right" width="300" src="assets/popup.png" alt="已连接画面与解说的 CastPhase 弹窗">

## 安装

1. 从[发布页](https://github.com/miociallo0721/CastPhase/releases/latest)下载 **[CastPhase.zip](https://github.com/miociallo0721/CastPhase/releases/latest/download/CastPhase.zip)**，解压到一个可以长期保留的文件夹。
2. Chrome 打开 `chrome://extensions`，Edge 打开 `edge://extensions`，开启「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择直接包含 `manifest.json` 的文件夹，再将 CastPhase 固定到工具栏。

需要支持标签页捕获和离屏文档的桌面版 Chromium 116 或更高版本。不同浏览器的实际支持情况可能有差异。更新时用新文件覆盖原目录，再到扩展管理页点击「重新加载」。

## 第一次使用

1. 打开想看的直播并播放，点击 CastPhase，选择「使用这个画面」。
2. 在另一个标签页播放解说，打开 CastPhase，选择「使用这个解说」。
3. **两个网页播放器都要保持有声。** 插件默认只输出解说，同时监听两路共有的背景声。显示「已同步」后，可以用一次触球或哨响确认效果。

关闭弹窗后同步仍会继续。想听两路声音就选「混合」，想听画面自带的声音就选「原声」。结束时点击「停止」释放捕获。默认快捷键为 **Alt+Shift+U**。

<br clear="both">

最多连接四个标签页。按需共享画面时，原画面角落会短暂显示黑白核验标记。核验失败时，请在原画面页重新打开扩展，或配对时开启画面捕获。「上次已同步 · 复核中」表示沿用上次延迟，正在等待新证据。

「同步详情」显示实际延迟、估计残差、人工补偿和可用音频时长。稳定 30 秒后，插件会按需缩小播放缓冲。若之后需要更长的延迟，补足历史音频前会保持原来的声音输出。自动跟踪开启时也可以微调。

## 时间对不上怎么办

| 遇到的情况 | 操作方法 |
| --- | --- |
| 解说比画面快 | 保持自动模式，插件会延迟解说。差距越大，需要积累的音频越多，最长可延迟 180 秒。 |
| 高清画面比解说快 | 点击「调整原播放器」。获得授权后，插件会尝试让原播放器回退、暂停或短暂变速。已经完成的回退不会自动撤销。 |
| 播放器不能回退 | 点「缓存画面」，在新窗口点「选择画面标签页」，共享原画面所在的标签页。等待缓存及复核后，在新窗口观看。关闭窗口即可返回原直播。 |
| 一直在匹配 | 确认两边都能听到相同的现场声。如果声音完全不同但画面相同，可重新连接两路并勾选「包含画面」，再切换到「画面」模式。 |
| 显示「保持上次延迟」 | 广告、回放或卡顿可能中断识别。点「检查同步」重新测量。手动拖动进度后可点「重新同步」。 |
| 还有一点偏差 | 打开「同步详情 → 微调」。在刻度尺上按方向键调整 10 毫秒，按住 Shift 调整 1 毫秒。输入 `+100ms` 可增加延迟，输入 `0.750s` 可设定目标。Home 键重置调整。 |

点来源名称可调节增益、静音、独听或断开。要添加第三路声音，在对应标签页打开扩展，点「添加当前页为解说」。首页的「控制台」可调整声像、单声道和混音预设。外观提供 Signature、Studio、Future 三套配色，均支持深浅模式。

<details><summary>来源管理与同步详情</summary>

<img width="310" src="assets/source.png" alt="Source"> <img width="310" src="assets/sync-details.png" alt="Sync details">
</details>

<details>
<summary>查看混音控制台和六种配色</summary>

![Chromium 中的混音控制台](assets/console.png)

![三套主题的深浅模式](assets/collections.png)

</details>

## 隐私与限制

媒体处理全部在本机完成。无需账户，没有遥测，不上传音视频。每个标签页都需要你单独授权。捕获范围覆盖整个标签页，浏览隐私内容前请先停止。

自动匹配需要共同的声音或画面。设备负载过高、广告、受保护媒体或播放器自动追赶直播进度都可能中断同步。可选的延迟窗口会在本地重新编码画面。希望保留 HDR 和原生画质时，优先使用原播放器。CastPhase 无法绕过 DRM。

[隐私政策](PRIVACY.md) · [安全说明](SECURITY.md) · [同步原理](docs/DESIGN.md) · [兼容性与验证记录](docs/VERIFICATION.md)

## 从源码构建

安装 Node.js 24、npm 和 zip，依次执行 `npm ci` 和 `npm run build`，然后加载 `dist/` 目录。

[参与贡献](CONTRIBUTING.md) · [反馈问题](https://github.com/miociallo0721/CastPhase/issues/new/choose) · [MIT 许可证](LICENSE)
