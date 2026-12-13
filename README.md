<p align="center"><img src="assets/logo.svg" width="68" alt=""></p>
<h1 align="center">CastPhase</h1>
<p align="center"><strong>Your screen. Your commentary. In sync.</strong></p>
<p align="center"><a href="https://github.com/miociallo0721/CastPhase/releases/latest/download/CastPhase.zip"><strong>Download CastPhase.zip</strong></a> · <a href="README.zh-CN.md">简体中文</a> · <a href="CHANGELOG.md">What's new</a></p>

Watch the match on one site and listen to your favorite commentator on another. CastPhase is a Chromium extension that lines up the two broadcasts using sounds they share, like a crowd cheering, a whistle or an engine changing gears. The commentators can speak different languages.

<img align="right" width="300" src="assets/popup.png" alt="CastPhase popup with picture and commentary connected">

## Install

1. Download **[CastPhase.zip](https://github.com/miociallo0721/CastPhase/releases/latest/download/CastPhase.zip)** from [Releases](https://github.com/miociallo0721/CastPhase/releases/latest). Extract it to a folder you can keep.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge. Turn on **Developer mode**.
3. Choose **Load unpacked** and select the folder containing `manifest.json`. Pin CastPhase to the toolbar.

Requires desktop Chromium 116+ with tab capture and offscreen documents. Browser support varies. To update, replace the extracted files and click **Reload** on the extensions page.

## Connect two tabs

1. Play the video you want to watch. Open CastPhase and choose **Use this picture**.
2. Play the other broadcast in a second tab. Open CastPhase there and choose **Use this commentary**.
3. **Keep both players unmuted.** CastPhase routes the commentary to your speakers and listens for shared background sound. When **In sync** appears, check a clear event such as a kick or a whistle.

Close the popup and keep watching. Choose **Mix** to hear both feeds, **Original** for the picture's own sound, or **Stop** to release capture. The default shortcut is **Alt+Shift+U**.

<br clear="both">

Connect up to four tabs. When sharing a picture on demand, a small black-and-white marker briefly appears on the reference tab. If verification fails, reopen CastPhase on the picture tab or enable video capture when pairing. **Recent lock · rechecking** means the previous delay is playing while fresh evidence is pending.

**Sync details** shows applied delay, estimated residual, trim and available playback history. The audio buffer shrinks after 30 seconds of stable playback. If a larger delay later needs more history, the current sound continues until the buffer fills. Auto keeps tracking while you fine-tune.

## If the timing feels off

| What you notice | What to do |
| --- | --- |
| Commentary arrives early | Let Auto delay it. Large gaps need time to fill the audio buffer, up to 180 seconds. |
| The picture is ahead | Choose **Adjust player**. With permission, CastPhase can rewind, pause or briefly adjust the original player's speed. Completed seeks remain in effect. |
| The player cannot rewind | Choose **Buffer video**. In the new window select **Select picture tab** and share the original picture tab only. Watch there after buffering and verification. Close it to return to live video. |
| Matching takes a long time | Check that both feeds carry the same event sound. With different soundtracks, reconnect both with **Include video** and try **Visual** if they show the same footage. |
| The last delay is held | A break, replay or stalled input can interrupt matching. **Check sync** requests fresh evidence. Use **Resync** after a jump. |
| A small offset remains | Open **Sync details → Fine adjustment**. Use the arrow keys for 10 ms steps, Shift + arrow for 1 ms, or enter `+100ms` or `0.750s`. Home resets the adjustment. |

Click a source to adjust gain, mute, solo or disconnect it. To add another commentary, open CastPhase on that tab and choose **Add this commentary**. **Console** opens advanced mixing and saved mixes. You can switch between Signature, Studio and Future in light or dark mode.

<details><summary>Source controls and sync details</summary>

<img width="310" src="assets/source.png" alt="Source"> <img width="310" src="assets/sync-details.png" alt="Sync details">
</details>

<details>
<summary>View the mixer and all six color combinations</summary>

![CastPhase mixer in Chromium](assets/console.png)

![Signature, Studio and Future in light and dark modes](assets/collections.png)

</details>

## Privacy and limits

CastPhase processes media locally. No account, telemetry or media uploads. Each connected tab needs your permission. Capture includes the whole tab, so stop before opening private content.

Shared sound or motion is essential for automatic alignment. Heavy CPU load, ads, protected media and players that jump back to live can interrupt it. The optional delayed window re-encodes captured video locally. Prefer the original player for HDR and native quality. CastPhase cannot bypass DRM.

[Privacy](PRIVACY.md) · [Security](SECURITY.md) · [How synchronization works](docs/DESIGN.md) · [Compatibility and verification](docs/VERIFICATION.md)

## Build from source

Use Node.js 24, npm and the system zip utility. Run `npm ci` followed by `npm run build`, then load `dist/` as an unpacked extension.

[Contribute](CONTRIBUTING.md) · [Report a problem](https://github.com/miociallo0721/CastPhase/issues/new/choose) · [MIT License](LICENSE)
