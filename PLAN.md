# SketchFlow mobile app: plan

A cross-platform (iOS and Android) app for SketchFlow, the collaborative
whiteboard at sketchflow.online. It talks to the existing Rust API
(`sketchflow-backend`) and follows the look of the web app's BoardUI
components (https://www.boardui.com/), with the same SketchFlow logo.

## Goals

- Sign in with the same account as the web app (email and password, Google, GitHub).
- Browse workspaces and boards, and create, rename, duplicate and delete boards.
- Open a board and see it exactly as the web app draws it, with smooth pan and zoom.
- Edit on a phone or tablet: shapes, freehand pen, text, sticky notes, arrows, select, move, resize, undo.
- Live collaboration: other people's changes and cursors appear as they happen.
- Look and feel like SketchFlow: emerald accent, BoardUI-style controls, light and dark themes.

Out of scope for the first release: buying or changing a plan in the app (see
"Billing" below), presentations editing, AI drawing, version history, and the
MCP/agent settings. Those stay on the web app.

## Tech stack

| Area | Choice | Why |
|---|---|---|
| Framework | **Expo (SDK 58) + React Native 0.88, TypeScript** | One codebase for iOS and Android. Same language as `sketchflow-ui`, so element types and API shapes can be copied over directly. EAS builds the store binaries without managing native projects by hand. |
| Navigation | **Expo Router** | File-based routes, deep links (`sketchflow://board/<id>`, `https://sketchflow.online/board/<id>`) come almost for free. |
| Canvas | **@shopify/react-native-skia** | A GPU canvas that can draw every element type (shapes, paths, text, images, SVG icons) at 60 fps. This is the RN equivalent of the web canvas. |
| Gestures and animation | **react-native-gesture-handler + react-native-reanimated** | Pinch, pan and drag run on the UI thread, so the board stays smooth while JS is busy. |
| Server data | **TanStack Query** | Caching, refetching and loading/error states for boards, workspaces, notifications. |
| Editor state | **Zustand** | Small store for elements, selection, tool and undo stack; easy to read from Skia and gesture code. |
| Styling | **StyleSheet + a typed theme** ported from BoardUI's tokens | BoardUI itself is web-only (React Aria + Tailwind), so we copy its tokens (colours, radii, spacing, type scale) and rebuild the handful of components we need: Button, Input, Chip, Avatar, SegmentedControl, Dropdown/ActionSheet, Skeleton, Divider. Plain StyleSheet avoids a Tailwind-on-native layer that lags behind new RN releases. |
| Icons | **lucide-react-native** | The web app uses Lucide, so toolbar icons match. |
| Secure storage | **expo-secure-store** | Keeps the session token in the iOS Keychain / Android Keystore. |
| OAuth | **expo-web-browser** (auth session) | Opens Google/GitHub sign-in in the system browser and returns to the app. |
| Images | **expo-image-picker** | Add photos to a board (uses the existing presigned upload API). |
| Tests | **Jest (jest-expo) + React Native Testing Library** | Unit tests for the API client, element maths and the store; component tests for screens. |
| Lint/format | **ESLint (expo config) + Prettier** | Same habits as the web repo. |
| Builds and release | **EAS Build + EAS Submit**, later EAS Update for small fixes | Store builds from the command line or CI. |

Shared code: the element schema (`sketchflow-ui/src/types/element.ts`) and API
types are copied into `src/shared/` with a note saying where they came from.
If the copies start to drift, we can move them into a small shared package
later.

## Backend changes needed (in `sketchflow-backend`)

The API was built for a browser, so the app needs three small additions. Each
one is its own backend PR and keeps the web app working as it does now.

1. **Bearer token sign-in.** Today `require_current_user` reads only the
   `sketchflow_session` cookie. Also accept `Authorization: Bearer <same JWT>`,
   and let `POST /api/auth/login` and `/register` return the token in the
   body when the client asks for it (for example `"client": "mobile"`).
   Logout and "sessions revoked" keep working, because they use the same JWT
   checks.
2. **Google/GitHub sign-in that returns to the app.** The OAuth start routes
   take a `return_to`; allow a mobile return such as `sketchflow://auth`, and
   send back a short-lived one-time code (not the token itself in the URL)
   that the app swaps for a token at a new `POST /api/auth/mobile/exchange`.
3. **WebSocket for native clients.** `validate_origin` rejects connections
   without a browser `Origin`. Native apps don't send one, and the Origin
   check exists to stop other websites from using a visitor's cookie. Allow a
   connection with no Origin when it is authenticated by a bearer token (not
   a cookie), so the protection for browsers stays.

Everything else (boards, elements and revisions, workspaces, notifications,
uploads, library, templates) is used as it is.

## Billing

Apple and Google require their own in-app purchase for digital subscriptions
bought inside an app, and Paddle checkout can't be used there. For the first
release the app does not sell plans: it shows the workspace's current plan
and its limits (Free workspaces are read-only, locked boards, and so on),
with no buy button or price. A decision for later: add App Store / Play
subscriptions that map to the same per-seat Pro plan.

New workspaces start on Pro (`POST /api/workspaces` answers
`WORKSPACE_PAYMENT_REQUIRED`), so the app can't create one either. An account
with no workspace (`WORKSPACE_REQUIRED`) sees its pending invitations and
joins through one.

## Phases

Each phase ends with a working app and is committed in small steps (one
commit per step).

### Phase 0: Plan
- This document.

### Phase 1: Project setup
- Expo app with TypeScript, Expo Router, ESLint, Prettier, Jest.
- App name, bundle ids (`online.sketchflow.app`), the `sketchflow://` scheme.
- App icon, adaptive Android icon and splash screen made from the SketchFlow logo (`sketchflow-ui/public/favicon.svg`).
- Theme: BoardUI tokens (emerald accent, neutrals, radii, spacing, type), light and dark.
- Base components: Button, Input, Chip, Avatar, SegmentedControl, Skeleton, Divider, Screen.

### Phase 2: Backend support for mobile (backend repo)
- Bearer token sign-in, the mobile OAuth return and code exchange, and the WebSocket rule above, with tests.

### Phase 3: Sign-in
- API client: base URL per environment, bearer token, the API's `{ "error": "..." }` messages shown as they are.
- Sign in, create account and forgot password screens; Google and GitHub buttons.
- Session restore on launch, sign out.

### Phase 4: Workspaces and boards
- Workspace switcher (uses `x-workspace-id` like the web app).
- Board list with thumbnails, search, pull to refresh, recent and starred.
- Create, rename, duplicate, delete and restore from trash. Locked-board and plan-limit messages from the API.
- Notifications and workspace invitations (join; the API has no decline, like the web app).

### Phase 5: Board viewer
- Load `GET /api/boards/{id}/snapshot` (there is no `GET .../document`; that path only takes writes).
- Skia renderer for every element type: rectangle, ellipse, diamond, line, arrow, freehand, text, note, frame, image, svg/icon, embed (drawn as its box and URL, like the server).
- Pan, pinch zoom, zoom to fit, light/dark canvas.
- `src/canvas/scene.ts` ports the backend's `render_board` without Skia, so its unit tests check geometry, wrapping, clipping and colours directly. A pixel comparison with the server's PNG is still to do: it needs the local MCP server signed in.

### Phase 6: Editing
- Tool bar: select, hand, rectangle, ellipse, diamond, arrow, line, pen, text, note, eraser.
- Select, move, resize, rotate, delete; a style sheet for stroke, fill, width and font.
- Save through `PATCH`/`PUT /api/boards/{id}/elements` with `baseRevision` and `clientOperationId`; handle a revision conflict by reloading and replaying.
- Undo and redo.
- Saving is in `src/editor/sync.ts`: edits go out one at a time with `PATCH`, queued edits are merged into one, offline saves retry with the same operation id, and a 409 reloads the board and lays the unsent edits over it. Viewers and locked boards open read-only.
- Checked on the iOS simulator: shapes, arrows bound to shapes, pen, text, eraser, the style panel, moving, resizing, rotating and undo. Still to check by hand: notes and a real revision conflict from a second client.

### Phase 7: Live collaboration
- WebSocket per board: apply other people's operations, show their cursors and names.
- Reconnect after the network drops; queue local changes while offline and send them when back.

### Phase 8: More of the web app
- Add images (camera or photos) through the presigned upload API.
- Icon library and the personal drawing library.
- Create a board from a template.
- Open shared and public board links (universal links / app links).

### Phase 9: Release
- EAS build profiles (development, preview, production), app store screenshots and listings, privacy details.
- Crash reporting, and analytics only if wanted.
- TestFlight and Play internal testing, then the stores.

## Repo layout (planned)

```
src/app/             Expo Router screens: (auth)/, (app)/boards, (app)/board/[id], settings
src/api/             API client and one module per area (auth, boards, workspaces, ...)
src/shared/          element types and schema copied from sketchflow-ui
src/canvas/          Skia renderer, hit testing, geometry
src/editor/          Zustand store, tools, undo stack, save and sync
src/collab/          WebSocket client, presence
src/ui/              theme tokens and BoardUI-style components
assets/              icon, splash, fonts
```

## Risks

- **Canvas fidelity.** Hand-drawn shapes, fonts and arrows must match the
  web app closely. Phase 5 checks against the server's PNG render.
- **Performance on large boards.** Draw only what is on screen, cache static
  layers, and keep gestures on the UI thread.
- **Store review.** Billing is left out on purpose; sign in with Apple may be
  required on iOS because the app offers Google sign-in, which would mean a
  backend addition in Phase 2/3.
