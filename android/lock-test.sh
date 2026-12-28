#!/usr/bin/env bash
set -eu
trap 'adb logcat -d -s TurfTest:I AndroidRuntime:E; adb shell dumpsys activity services club.turf.test | head -50' EXIT
adb install TURF.apk
adb shell am start -W -n club.turf/.Main
sleep 4
adb shell pidof club.turf
adb shell am force-stop club.turf
adb install -g android/build/outputs/apk/debug/Turf-debug.apk
adb shell cmd location set-location-enabled true
adb shell svc power stayon false
adb shell settings put system screen_off_timeout 120000
adb logcat -c
adb shell am start -W -n club.turf.test/club.turf.LockTest
sleep 4
adb shell dumpsys activity services club.turf.test | grep 'isForeground=true'
adb emu geo fix 74.243 16.705
sleep 3
adb shell input keyevent KEYCODE_HOME
sleep 2
adb shell input keyevent KEYCODE_SLEEP
sleep 3
adb shell dumpsys power | grep -E 'mWakefulness=(Asleep|Dozing)'
for lon in 74.2431 74.2432 74.2433 74.2434 74.2435 74.2436; do
  adb emu geo fix "$lon" 16.705
  sleep 2
done
adb shell dumpsys power | grep -E 'mWakefulness=(Asleep|Dozing)'
adb shell dumpsys activity services club.turf.test | grep 'isForeground=true'
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
adb shell am start -W -n club.turf.test/club.turf.LockTest
sleep 3
adb logcat -d -s TurfTest:I | grep -E 'screenOff=([2-9]|[1-9][0-9]+) '
if adb shell dumpsys activity services club.turf.test | grep -q 'isForeground=true'; then
  echo 'GPS did not stop'
  exit 1
fi
echo 'Screen-off samples recovered and GPS service stopped'
