#!/usr/bin/env bash
set -euo pipefail

APP_APK_PATH="./android/app/build/outputs/apk/debug/app-debug.apk"
BUNDLE_ID="${HARNESS_ANDROID_BUNDLE_ID:?HARNESS_ANDROID_BUNDLE_ID is required}"
APP_ACTIVITY="${HARNESS_ANDROID_MAIN_ACTIVITY:-${BUNDLE_ID}/.MainActivity}"
STARTUP_TIMEOUT_SECONDS="${HARNESS_ANDROID_STARTUP_TIMEOUT_SECONDS:-60}"
HARNESS_TIMEOUT_SECONDS="${HARNESS_ANDROID_TEST_TIMEOUT_SECONDS:-720}"

echo "Waiting for emulator..."
adb wait-for-device

echo "Installing APK from ${APP_APK_PATH}..."
adb install -r "${APP_APK_PATH}"

echo "Checking app startup..."
adb logcat -c || true
adb shell am force-stop "${BUNDLE_ID}" || true
adb shell am start -W -n "${APP_ACTIVITY}"

launch_deadline=$((SECONDS + STARTUP_TIMEOUT_SECONDS))
while true; do
  if adb shell pidof "${BUNDLE_ID}" | tr -d '\r' | grep -Eq '[0-9]+'; then
    break
  fi

  if (( SECONDS >= launch_deadline )); then
    echo "App ${BUNDLE_ID} did not start within ${STARTUP_TIMEOUT_SECONDS}s."
    adb logcat -d -b crash || true
    exit 1
  fi

  sleep 2
done

# Ensure the process does not die immediately after launch.
sleep 5
if ! adb shell pidof "${BUNDLE_ID}" | tr -d '\r' | grep -Eq '[0-9]+'; then
  echo "App ${BUNDLE_ID} crashed shortly after launch."
  adb logcat -d -b crash || true
  exit 1
fi

adb shell am force-stop "${BUNDLE_ID}" || true

# Record the emulator screen while the tests run. screenrecord stops after
# 180s at most, so record consecutive segments.
(
  for segment in 0 1 2 3; do
    adb shell screenrecord --time-limit 180 "/sdcard/harness-screen-${segment}.mp4" || break
  done
) &
recorder_pid=$!

echo "Running harness tests (hard timeout: ${HARNESS_TIMEOUT_SECONDS}s)..."
set +e
timeout --foreground --kill-after=30s "${HARNESS_TIMEOUT_SECONDS}" yarn test:harness:android
exit_code=$?
set -e

kill "${recorder_pid}" 2>/dev/null || true
adb shell pkill -INT screenrecord || true
wait "${recorder_pid}" 2>/dev/null || true

if [[ "${exit_code}" -ne 0 ]]; then
  # The emulator is gone after this script, so collect debugging output now.
  # The workflow uploads ./harness-artifacts when the tests fail.
  echo "Collecting screen recordings, camera frames and logcat..."
  mkdir -p harness-artifacts
  sleep 2 # let screenrecord finalize the mp4
  for recording in $(adb shell ls /sdcard/ | tr -d '\r' | grep '^harness-screen-.*\.mp4$'); do
    adb pull "/sdcard/${recording}" harness-artifacts/ || true
  done
  adb pull "/sdcard/Android/data/${BUNDLE_ID}/files/harness-camera-frames" harness-artifacts/ || true
  adb logcat -d > harness-artifacts/logcat.txt || true
fi

if [[ "${exit_code}" -eq 124 ]]; then
  echo "Harness tests exceeded ${HARNESS_TIMEOUT_SECONDS}s and were aborted."
  exit 1
fi

exit "${exit_code}"
