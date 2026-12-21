# Mobile build + test (Flutter, FlutterFlow export, React Native / Expo)

Used by the Integrator (build) and the Tester (QA) whenever `stack.json.layers.mobile` is not `none`. Work through every rung you can; never stop because a rung is unavailable. Record each rung's result in `build.json.mobile` and in the QA report.

## Integrator: build
1. Toolchain check, record versions: `flutter --version` / `node -v && npx expo --version`, `adb version`, `xcrun simctl list devices` (macOS only).
2. Static: `flutter analyze` (or `npx tsc --noEmit && npx eslint .`). Errors are build blockers.
3. Unit + widget tests: `stack.json.test_cmds.mobile` (default `flutter test` / `npx jest`).
4. Artifacts:
   - Android debug APK: `flutter build apk --debug` (or `npx expo prebuild && cd android && ./gradlew assembleDebug`). Save its path as `build.json.mobile.apk`.
   - iOS simulator build (macOS + Xcode only): `flutter build ios --simulator --debug`. Save as `build.json.mobile.ios_app`.
   - Web build for UI QA: `flutter build web` (or `npx expo export --platform web`), serve it locally (`python3 -m http.server <port> -d build/web`), and save the URL as `build.json.mobile.web_url`.
5. Point the app at the local E0 backend (`--dart-define=API_BASE=http://10.0.2.2:<port>` for the Android emulator, `http://127.0.0.1:<port>` for iOS sim / web). Never at production.

## Tester: QA ladder (take every rung available)
1. **Device/emulator run (best).**
   - Android: if `adb devices` lists nothing, start the first AVD headless: `emulator -list-avds` then `emulator -avd <name> -no-window -no-audio &` and `adb wait-for-device`.
   - iOS (macOS): `xcrun simctl boot "<first available iPhone>"`.
   - Run `flutter test integration_test` (or Maestro flows: `maestro test .maestro/`) for every P0/P1 flow from the PRD (login, main create/list/detail, payments in test mode, push permission prompt, offline then reconnect).
   - Screenshots per step: `adb exec-out screencap -p > qa/evidence/<case>.png` / `xcrun simctl io booted screenshot`.
2. **Web build via Playwright (always possible).** Run the same flows on `build.json.mobile.web_url` with the Playwright MCP at a phone viewport (390x844). Covers layout, navigation, forms, API wiring.
3. **Device-only checks** (camera, BLE, background location, push delivery, biometrics, app size, cold start): run on the emulator/simulator if rung 1 worked; otherwise list them in the report under "Not tested (needs device)" with the exact steps a tester should do. Never mark them passed.

Findings follow the autotest module rules (verified, evidence attached, `status: confirmed` only when reproduced). The verdict may be READY only if rung 1 or rung 2 covered every P0 flow.
