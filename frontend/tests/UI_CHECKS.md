# Telegram Mini App UI checks

## Automated

- `npm test` (Node 22.6+): nutrition, form validation, local dates, viewport geometry.
- `npm run lint` and `npm run build`.
- With the frontend Vite server on `127.0.0.1:5173`, run
  `tests/telegram-ui.browser.mjs` using the Playwright MCP `browser_run_code` tool's
  `filename` argument. It is a standalone async Page function and needs no added
  project dependencies. Run from the repository root with a disposable browser context: it intercepts requests,
  supplies a fake Telegram SDK/WebSocket and replaces confirmation dialogs with
  deterministic test answers. It never uses a real Telegram account or AI API.

The browser suite checks retained entry drafts/photos/comments and submitted dates,
photo object-URL cleanup on replacement/removal/unmount, accepted and
cancelled Telegram back, modal focus/inert/restore, profile navigation guards,
field errors, disabled wheels during delayed profile save, layout at
320/360/375/390/430px, calendar targets and section
preservation, chat viewport events, partial-load failures/retry and birthday controls.

## Real-device release gate (not replaced by browser mocks)

Run inside Telegram iOS and Android, including a lower-performance Android device:

- Expanded/collapsed viewport and fullscreen if enabled; rotate the device.
- Top/bottom/side safe areas: no duplicate insets or obscured content.
- Open/dismiss keyboard in chat, name, macro fields and entry form; active inputs,
  composer, save action and navigation stay reachable.
- Telegram BackButton and close confirmation; cancelling retains text, photo,
  comments, date and corrected nutrition values.
- VoiceOver/TalkBack: labels, selected values, field errors, dialog isolation,
  direct picker input and focus restoration.
- Larger system text and reduced motion; long names, descriptions and AI output.
- Camera/gallery permissions, replacement/removal of a photo and failed AI calls.
- Offline/reconnect, failed save and failed section refresh retain cached data or
  show an explicit retry state, not an authoritative empty/zero state.

Keep the existing trial font out of a production release until its license is
confirmed or a licensed replacement is supplied.
