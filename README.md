# getTeamsVTT

A CLI that downloads the `.vtt` transcript from an open Microsoft Teams meeting recap window.

It connects to the Teams desktop app via the Chromium remote debugging protocol, finds an open recap tab, and triggers the "Download VTT" action.

## Requirements

- Node.js (ESM support — Node 18+)
- Microsoft Teams desktop app
- macOS (the auto-restart flow uses `osascript`; manual launch works on other platforms)

## Install

```sh
npm install
npm link
```

This exposes the `getTeamsVTT` command on your `PATH`.

## Usage

1. Open a meeting recap in Microsoft Teams (the page that shows the transcript download button).
2. Run:

   ```sh
   getTeamsVTT
   ```

3. If Teams isn't running with remote debugging enabled, the CLI will offer to quit and relaunch it for you with the required flag (`--remote-debugging-port=9222`).
4. If multiple recap windows are open, pick one from the list. The transcript downloads to Teams' default download location and the final path is printed.

### Manual launch (if you'd rather start Teams yourself)

```sh
WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS="--remote-debugging-port=9222 --remote-allow-origins=http://localhost:9222" \
  open -a "/Applications/Microsoft Teams.app"
```

## How it works

1. Queries `http://localhost:9222/json/list` for Teams' debug targets.
2. Filters for tabs whose URL contains `xplatplugins.aspx` (the recap surface).
3. Opens a WebSocket to the chosen target and evaluates a snippet that finds the transcript download button, opens its submenu, and clicks the VTT option.
4. Listens for `Browser.downloadProgress` and resolves with the saved file path once the download completes.

## License

See [LICENSE](LICENSE).
