# Pulse launcher 2.0

Replace previous bookmarks at /#install by dragging the new link to the bookmarks bar or replacing the old location with the copied javascript: URL. Old bookmarks contain their own launcher and will not update automatically. Remove the old entry to uninstall it.

A user click opens /premium?launch=bookmark in a compact top-level window with the opener detached. Repeated activation on that page focuses the existing window while it is open. If a browser disallows popups the launcher offers an ordinary link in a dismissible panel. If the browser disallows bookmarklets entirely, visit /premium directly. The old iframe could not load localhost from many public sites.

The application reports signed-in launches and installation attempts. A drag, URL copy or query string is not proof of installation. No host cookies, browser bookmark database, clipboard content, wallet information, outside site URLs or page contents are read. Only an explicit Copy action writes the URL to the clipboard.

Edit packages/bookmarklet/launcher.js and run pnpm bookmarklet to regenerate the web assets. TRACKER_URL optionally sets a deployment origin. Without it the site uses its own origin and the text artifact uses APP_URL. Host the web app with HTTPS before distributing invitations beyond the local machine.


## Keeping Telegram launch alerts with a replacement launcher

Have the bookmark open the Pulse origin at `/premium?launch=bookmark` on a user click. The Premium page submits the launch to Pulse after authentication. The server adds the invitation reference and delivers the Telegram notification if configured. Keep the bot token, operator keys and invitation codes out of bookmark JavaScript. No calls from a host page to Telegram are needed.

After regenerating the bookmarklet, rebuild and restart the web app, then install the updated bookmark. Use a disposable invitation to check the launch in its timeline and confirm Telegram shows Sent. A launcher that never opens Premium will need a separate integration.


## Optional Pulse Save helper for Chromium

Pulse can observe a drag starting, a link being copied and Premium opening. The website alone cannot confirm a native browser save. To report an actual creation, the optional Manifest V3 extension creates one ordinary bookmark when the member clicks its button. This bookmark opens Premium in a tab. The original drag-and-drop JavaScript launcher remains available for the compact window.

1. For a local test build, run `pnpm bookmarklet` and open `chrome://extensions` in a test profile. Choose Developer mode and Load unpacked, then select `packages/pulse-save`. Chrome asks for bookmarks permission. Review the source before granting it. This helper never lists, inspects, edits or monitors other bookmarks.
2. Reload the Pulse home page. Under Install, link your invite or use an existing signed-in session. Choose **Save Pulse as a regular bookmark**. Chrome saves it to the default folder. An alert is sent only after the creation call succeeds and Pulse accepts the signed-in event.
3. Check the invitation’s event stream for **Bookmark added**. Clicking the new bookmark generates a separate launch event. Signed-in activity reports are client events. They cannot prove who used a code, whether a bookmark is still installed, or that a request was authentic beyond the session.

For distribution, set APP_URL to the actual HTTPS site origin before building and distribute a reviewed extension through your chosen browser store. The included development build targets localhost:3000. No permission is requested to inspect other sites. Removing the helper does not remove a previously created bookmark.
