# TURF. Outdoor club · Phase 3.5

## Deploy on Vercel

1. Create an empty [Turso database](https://app.turso.tech/) for this deployment. Choose a database near the Vercel function region. Get its libSQL URL and a database token with read and write access.
2. Import the GitHub repository into Vercel. Use Next.js, Node 24.x and the repository root. Keep the framework's default output directory. The repository sets the cloud build command.
3. In the project environment variables set **TURSO_DATABASE_URL** (starts with libsql://) and **TURSO_AUTH_TOKEN** for Production. Use a separate database for Preview deployments that need persistent data. Keep both values server-side. Never commit a token.
4. Deploy. The API creates the database tables on first use. A fresh visit to /api/state returns HTTP 200 with null. If it returns 503, check the two variables and redeploy.
5. Check the HTTPS link in a private window. Register a test nickname, create a crew and open its invite from another browser. Confirm that both members appear. Check phone GPS outdoors before sharing the link with evaluators.

Vercel runs the Next.js API in app/api/[action]/route.js. It shares the local scoring and membership logic. Visible clients refresh every four seconds. Unfinished teammate positions expire from view after 45 seconds. This is a small-group prototype. The local SQLite file and existing profiles are not uploaded. The Android debug client is for local USB tests only.

## Development
Run npm run dev and open http://localhost:3000. The launcher reuses a running TURF API at 127.0.0.1:3210 or starts it alongside Next.js. Next proxies /api including event streams. Use npm run dev instead of npx next dev for automatic API startup. Next.js permits the computer’s local IPv4 addresses for development. A phone can use Demo on a plain HTTP LAN link. Live browser GPS requires a secure context.

## Production preview
Use Node 24. From this directory run npm ci, npm run build, npm test and npm start. Open http://127.0.0.1:3210. The Node service serves the Next.js export, API and server-sent events. Static hosting alone does not run multiplayer. Restart with npm start.

## Two-player walkthrough
Use a normal window and an incognito window for distinct guest identities. Choose a nickname, then Outdoor. Friends only and Group vs group each support multiple groups. Create a group and open Crew to copy the link. Open that link in the other window, enter a nickname and confirm Join group. Alternatively choose Join with invite and paste the code. Crew lists members in join order. You → Switch mode changes maps.

Start a GPS activity on one map. Keep the screen visible. Watch the same map from the second window. Live H3 blocks are provisional, expire after disconnection and are committed on Finish. The first completed claim sets a cell’s colour for that month. Discard removes the live preview. Only completed sessions persist. Demo sessions use a separate browser-only sample course and do not affect real standings.

## Monthly results
The server assigns a session to the calendar month when it finishes, using IST. The most distinct resolution-11 H3 blocks wins, with shared wins for ties. Maps reset each month. Last month’s winners appear in Ranks. Solo standings contain solo profiles only. Group standings contain competing teams only. No member standings are calculated or returned for private crews. Monthly standings have no block cap. Optional head-to-head races use fixed boundaries. GPS checks filter jumps, but client-reported movement is not proof against cheating.

## Storage and privacy
SQLite in data/turf.sqlite uses WAL. Keep data outside the public site and version control. Guest profiles use an HTTP-only session cookie. Clearing it loses access. The Phase 2 browser data remains separate and is not automatically uploaded. Anyone with a crew invite can join and see the crew’s map. Group members see approximate locations in the form of cells, not the raw GPS trace. Competing players see names, identifiers and scores only. Leaflet requests tiles for the visible area from OpenStreetMap. See https://operations.osmfoundation.org/policies/tiles/.

## Self-hosting with Express
The default is loopback only. Local invite URLs work on this machine. For phones, host a single long-running Node instance behind HTTPS with persistent disk, proxy /api/events without buffering and set SECURE_COOKIE=1. PORT and HOST configure the listener. The live stream registry is in memory. This self-hosted mode is separate from the Vercel configuration.

## Checks and credits
npm test runs TypeScript plus GPS and in-memory multiplayer tests. Original SVG demo and canvas illustration, Leaflet, OpenStreetMap contributors, H3, GSAP, Lucide, Manrope and Anton via Fontsource.


## Outdoor update
Under Group vs group, the group creator opens Crew → Set up or join a race. Tap a public location, select a hexagon footprint and choose 1–31 days. The race code is different from a member invitation. A second crew creator enters the race code to start the timer. Only sessions started after joining and finished before the deadline count. First completed claim of the whole area wins. Otherwise highest coverage wins, ties are shared and zero coverage has no winner. Monthly scores and private groups are independent. Avoid unsafe blocks. Footprints include buildings and may include inaccessible areas.

Overlap by multiple friends produces coloured wedges. Each cell scores once. The server checks membership, session starts, elapsed time, speed limits, duplicates and distance bounds. It cannot guarantee the authenticity of a phone's location. The browser asks to keep the display awake where supported. A locked browser may stop tracking.

On completion use Replay, Hide route, Share card or Save PNG. The sketch is a relative outline saved in browser storage on this device. Route shapes can still reveal places. Hide the outline before sharing sensitive routes. GPS sessions remain in the server database. You displays this month's sessions.

## Android debug build
Use JDK 21, Android SDK 36 and Gradle 8.14.3. Run gradle -p android assembleDebug. The debug app points to the development host over a USB reverse tunnel. With npm start running and an authorised test phone, use adb reverse tcp:3210 tcp:3210 and adb install -r android/build/outputs/apk/debug/Turf-debug.apk. Keep USB connected for the server. Start a workout with the app visible and allow precise location. The foreground service uses a recording notification and queues GPS points while Android suspends the web view. Unlock and reopen the app to drain pending points before finishing. Stopping from the notification stops collection. It does not submit the activity. Closing the app or process death may lose an unfinished session. This build is for local tests only. It requires a real-device check and a production HTTPS endpoint before distribution.
