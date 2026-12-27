# Device setup — Echo Show 8 (1st gen, 2019, "crown")

Everything that has to be done on or to the device lives here. If it isn't written down
here, it isn't part of the setup.

## Known device facts

Collected 2026-09-13 from the development unit; ROM, WebView, security and timeout rows rechecked 2026-12-22.

This is the **1st gen** Echo Show 8 (2019, model C7H6N3, MediaTek MT8163). The 2nd gen (2021) is a different
device, codename `athena`; the `crown` ROM does not support it. Check yours with
`adb shell getprop ro.product.device` → `crown`.

| Item | Value | How to check |
|---|---|---|
| ROM | LineageOS `18.1-20261101-UNOFFICIAL-crown` (v0.7), Android 11 (API 30), `userdebug` | `adb shell getprop ro.lineage.version` |
| Screen | 1280x800 physical, density 213 | `adb shell wm size; adb shell wm density` |
| WebView | `com.android.webview` **146.0.7680.153** (AOSP, not Google's); ROM v0.2 had 139.0.7258.143 | `adb shell dumpsys webviewupdate` |
| Security | Patch level 2024-02-05 (same in v0.2 and v0.7); SELinux permissive, so keep nothing sensitive on it | `adb shell getprop ro.build.version.security_patch; adb shell getenforce` |
| Google Play Services | Not assumed / not used | — |
| Accounts | 0 (required for `dpm set-device-owner`) | `adb shell dumpsys account \| head` |
| Device owner | none | `adb shell dumpsys device_policy \| grep -i owner` |
| Root | No `su`; "Rooted debugging" (`adb root`) available in Developer options | `adb root` |
| Launchers installed | Nova (`com.teslacoilsw.launcher`), Launcher3 | `adb shell pm list packages \| grep launcher` |
| Screen timeout | 60s, stay-awake off before setup; 30 min, stay-awake on with the kiosk installed | `adb shell settings get system screen_off_timeout; adb shell settings get global stay_on_while_plugged_in` |

Notes:
- `dpm list-owners` does **not** exist on Android 11; use `dumpsys device_policy`.
- A lock screen (swipe keyguard, no PIN) appears after screen-off. The app dismisses it
  itself. To dismiss manually: `adb shell input keyevent KEYCODE_WAKEUP && adb shell wm dismiss-keyguard`.
- Wi-Fi ping is 5–30 ms while awake, but was 100–2000 ms while the screen was off
  (Wi-Fi power save). Keep the screen on and use generous watchdog timeouts.

## Verified on the device (2026-09-13)

- **Viewport.** The WebView lays screens out at 1280×800 CSS px (scale 0.751), matching the desktop
  preview. This needs `useWideViewPort` + `loadWithOverviewMode` in the shell **and** a viewport meta
  of `width=1280` *without* `initial-scale` (with `initial-scale=1` it renders at 961×601 and overflows).
- **Fonts.** Roboto thin weights render; ShowRunner's self-hosted web fonts load from the LAN server.
- **Wi-Fi.** With the kiosk in the foreground (screen on, low-latency Wi-Fi lock held) pings from the
  LAN are ~5–20 ms. While the screen dozes they rise to 100–2000 ms.
- **adb over Wi-Fi is fragile for big transfers.** A stalled `adb install` over the network kept the
  adb server pushing data and made the Echo's HTTP connections take 5–20 s. Install APKs over
  **USB**, or `adb disconnect <device-ip>:5555` if a network transfer hangs.
- **Kiosk modes.** Launcher mode: Home returns to ShowRunner, the Home picker switches to Trebuchet /
  Nova / View Assist and ShowRunner doesn't take the screen back, and it comes back after reboot.
  Strict mode: Home, Recents and other apps are blocked and there's no keyguard; leaving it from the
  exit menu clears device owner without a reset (tested 2026-09-13).
- **Direct Boot.** After a reboot Android shows the direct-boot-aware Launcher3 first and doesn't switch
  to the default Home app on unlock; the boot receiver brings ShowRunner forward when it's the default Home.

## 1. Enable adb over the network (one time)

1. Settings → About → tap **Build number** 7 times to unlock Developer options.
2. Settings → System → Developer options:
   - **USB debugging**: on.
   - **Rooted debugging**: on (needed once, for step 4).
3. Connect USB once and accept the **"Allow USB debugging?"** RSA prompt on the device
   (tick "Always allow from this computer").
4. Make adb listen on TCP 5555, persistently across reboots:
   ```sh
   adb root
   adb shell setprop persist.adb.tcp.port 5555
   adb unroot
   adb tcpip 5555
   ```
5. Unplug and connect over Wi-Fi (accept the RSA prompt again if shown):
   ```sh
   adb connect <device-ip>:5555
   adb devices -l
   ```

> Android 11's **Wireless debugging** toggle is a different mechanism (pairing code, random
> port, TLS). Don't use it for this project; scripts expect the fixed `:5555` port.

Give the device a DHCP reservation so its address stays put. Scripts read the adb target from
`ANDROID_SERIAL` (for example `export ANDROID_SERIAL=<device-ip>:5555`); with it unset they use the
only connected device.

If `adb` is not on your PATH it lives at `~/Library/Android/sdk/platform-tools/adb` on macOS.

## 2. Install the app

From the repo root (builds a debug APK with Android Studio's JDK if `JAVA_HOME` isn't set):

```sh
# USB is more reliable for the 7 MB APK; find the serial with `adb devices`
scripts/install.sh --serial <usb-serial> \
  --server http://<server-lan-ip>:3000 \
  --home                # launcher kiosk mode (recommended); add --strict for strict mode
```

Then open **Add a display** in the dashboard so the display can register. Only when the server sets
`DEVICE_SHARED_SECRET`, add `--secret <that value>` instead; the script refuses an empty `--secret`.

What it does, step by step (run these by hand if you prefer):

```sh
PKG=com.notglossy.showrunner
cd apps/android && ./gradlew assembleDebug && cd -
adb install -r -t apps/android/app/build/outputs/apk/debug/app-debug.apk   # -t: debug builds are testOnly
adb shell appops set $PKG MANAGE_EXTERNAL_STORAGE allow     # read /sdcard/showrunner/config.json
adb shell appops set $PKG SYSTEM_ALERT_WINDOW allow         # bring the kiosk forward after boot/update
adb shell mkdir -p /sdcard/showrunner
adb push config.json /sdcard/showrunner/config.json         # step 3
adb shell cmd role add-role-holder android.app.role.HOME $PKG 0   # step 4: default Home app
adb shell am start -n $PKG/.MainActivity
```

Logs: `adb logcat -s ShowRunner ShowRunner.Web ShowRunner.Kiosk ShowRunner.Config ShowRunner.Boot`

### Release builds (your own signing key)

Debug builds are signed with this machine's automatic debug key, so only this machine can build updates for them.
Release builds are signed with your key, aren't debuggable (no `run-as`, no WebView DevTools), and install from any
machine that has the key.

1. **Create the key once** (Android Studio's JDK has `keytool`; there's no system Java):
   ```sh
   mkdir -p ~/keys
   "/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin/keytool" -genkeypair -v \
     -keystore ~/keys/showrunner-release.jks -alias showrunner \
     -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=ShowRunner"
   ```
   The `-dname` fields are embedded in every APK and readable by anyone. **Back up the `.jks` file and its password.**
   Without them you can never update the installed app again.
2. **Tell Gradle** in `~/.gradle/gradle.properties` (`chmod 600`; never the repo or `.env`):
   ```properties
   SHOWRUNNER_KEYSTORE=/Users/you/keys/showrunner-release.jks
   SHOWRUNNER_KEY_ALIAS=showrunner
   SHOWRUNNER_KEYSTORE_PASSWORD=...
   # SHOWRUNNER_KEY_PASSWORD=...   only if the key's password differs (not with keytool's default PKCS12)
   ```
   Environment variables with the same names also work (e.g. for CI). Without them, release builds fail with a clear error.
3. **Build and install:** `scripts/install.sh --release --home --serial <usb-serial>`.
   `versionCode` is the git commit count, so newer commits always install over older ones.
4. **Switching an installed device between debug and release** (different keys) needs one uninstall:
   `scripts/install.sh --release --reinstall --home --serial <usb-serial>`. The app keeps its device ID in
   `/sdcard/showrunner/device-id` and its config in `/sdcard/showrunner/config.json`, so it reconnects as the same
   claimed display. Intent-extras config and a strict-mode device owner don't survive the uninstall. Leave strict mode
   first, and re-send extras if you used them.

5. **CI releases** (`.github/workflows/release.yaml`) build the same signed APK from the same key when a `v*` tag
   is pushed and attach it to a GitHub release (a pre-release when the tag has a suffix like `-beta.1`), together
   with the server image `ghcr.io/notglossy/showrunner:<tag>` (see the README). GHCR creates that package private
   on the first push: make it public once (GitHub → Packages → showrunner → Package settings → Change visibility),
   or every `docker pull` needs `docker login ghcr.io`. Give the
   repository the key once, as Actions secrets, never as files in the repo:
   ```sh
   gh secret set SHOWRUNNER_KEYSTORE_BASE64 --body "$(base64 < ~/keys/showrunner-release.jks)"
   gh secret set SHOWRUNNER_KEY_ALIAS --body showrunner
   gh secret set SHOWRUNNER_KEYSTORE_PASSWORD   # prompts; add SHOWRUNNER_KEY_PASSWORD only if it differs
   ```
   The release job prints the signing certificate's SHA-256 in its summary and release notes so an APK can be
   checked against it with `apksigner verify --print-certs`.

Check which key an APK uses: `apksigner verify --print-certs app-release.apk` (in `~/Library/Android/sdk/build-tools/*/`).

### Installing a published release

Releases on GitHub carry a release-signed APK, so no Android build is needed on your machine, only adb:

```sh
scripts/install.sh --apk ~/Downloads/showrunner-v0.2.0-beta.1.apk --home --serial <usb-serial> \
  --server http://<server-lan-ip>:3000        # plus --secret <value> if the server sets DEVICE_SHARED_SECRET
```

Without a checkout, download the script on its own (it needs only `adb` and `python3` when used with `--apk`):
`curl -fsSLO https://raw.githubusercontent.com/notglossy/showrunner/main/scripts/install.sh`, then `bash install.sh …`.

Updating from a debug build to a release APK needs `--reinstall` once (different signing key), as in step 4 above.

## 3. Configure the server URL and secret

Without config the app (0.3 or later) shows a setup wizard on the display: **Before we start** (once),
then **Server address**. Type the server's address (`http://<server-lan-ip>:3000`), tap **Connect**, and the
app checks the server's `/api/health`: it asks for the shared secret only when that server requires one,
and says so when the server's registration window is closed (dashboard → Devices → **Add a display**,
then tap Connect again). Then it registers and shows the pairing code. The wizard is enough for a
home install; the two adb options below do the same without touching the display, and the wizard
keeps checking for them every 5 seconds.

On **Devices**, **Hide** collapses the instructions but leaves registration open. The countdown
shows how long is left. Use **Close now** to stop registration early; claiming a display also closes it.

A **running** app (already showing a screen) only reads `config.json` when it starts. To point it at a
different server, use the exit menu's **Change server…** (hold the top-left corner 3 s, PIN if set),
or option 2, which applies immediately, or push the file and `adb reboot`.

**Option 1: config file** (needs the `MANAGE_EXTERNAL_STORAGE` app op from step 2):

```json
{ "serverUrl": "http://192.168.1.34:3000", "sharedSecret": "<DEVICE_SHARED_SECRET>" }
```

`sharedSecret` is only needed when the server sets `DEVICE_SHARED_SECRET`; without it, the display
registers while **Add a display** is open in the dashboard (app 0.3 or later).

```sh
adb shell mkdir -p /sdcard/showrunner
adb push config.json /sdcard/showrunner/config.json
```

**Option 2: intent extras** (stored in app preferences; works on a running app too):

```sh
adb shell am start -n com.notglossy.showrunner/.MainActivity \
  --es serverUrl http://192.168.1.34:3000 --es sharedSecret <DEVICE_SHARED_SECRET>   # sharedSecret optional
```

Option 2 is the way to **change servers on a locked kiosk**: the running app saves the values,
re-registers, and loads the new server within a second, without leaving lock task mode. Keep the
secret out of your shell history, for example `--es sharedSecret "$(grep '^DEVICE_SHARED_SECRET=' .env | cut -d= -f2-)"`.

If both exist, whichever was written most recently wins. `serverUrl` must be `http://` or
`https://` (a trailing slash is ignored). Use HTTPS once the server is behind a TLS proxy; plain
HTTP is currently allowed by `res/xml/network_security_config.xml`.

## 4. Kiosk mode

ShowRunner reports its mode to the dashboard (device page → Kiosk mode). You never need a factory reset to leave it.

### Launcher mode (recommended)

ShowRunner is the device's **default Home app**, like the Home Assistant kiosk apps. Home, boot and app updates
bring it back; the system bars are hidden but can be swiped in, and you can switch Home apps at any time.

```sh
adb shell cmd role add-role-holder android.app.role.HOME com.notglossy.showrunner 0
```

Or on the device: Settings → Apps → Default apps → Home app → ShowRunner. (`cmd package set-home-activity` also
works until the next reboot; the HOME role is what persists.) The app shows over a swipe lock screen and dismisses
it; a PIN/password lock screen stays.

To switch away: exit menu → **Choose Home app…**, or the Settings path above. ShowRunner then stops taking the
screen after boots and updates.

### Strict mode (optional)

Device owner + lock task: status bar, navigation, Home, Recents and other apps are blocked and the keyguard is
disabled. Requires **zero accounts** (`adb shell dumpsys account | head` → `Accounts: 0`).

```sh
adb shell dpm set-device-owner com.notglossy.showrunner/.KioskDeviceAdminReceiver
adb reboot    # comes back locked (~45 s)
```

Check: `adb shell dumpsys activity activities | grep mLockTaskModeState` → `LOCKED`.

Leave strict mode (any build, no factory reset): exit menu → **Leave strict mode** (tap twice), or the device page
in the dashboard → **Leave strict mode**. The app undoes its policies and gives up device ownership; it stays
installed. Then choose a Home app. From adb (debug builds only, which are `testOnly`):
`adb shell dpm remove-active-admin com.notglossy.showrunner/.KioskDeviceAdminReceiver`.

While strict mode is on, `am force-stop` has no effect; reconfigure with intent extras (step 3) or `adb reboot`.

### Exit menu

**Press and hold the top-left corner for 3 seconds.** If a PIN is set (dashboard → Settings → Kiosk exit menu,
4-8 digits) the menu asks for it. The device keeps a salted hash, so this works while the server is down. It's a
convenience lock, not strong security. Options: Choose Home app (not in strict mode), Open Android settings,
Leave strict mode (strict only), Change server… (the setup wizard, prefilled; Cancel reconnects to the current server),
Reload.

From the dashboard (device page → Commands): **Open exit menu** (no PIN), **Open Android settings**, **Leave strict
mode**. These wait for the next heartbeat (normally within 30 seconds) and expire after 5 minutes.
Screens (JavaScript) can't trigger them. **Reload page**, **Refresh data** and **Show once** are
available while the display is online. If its page is disconnected when you send a command, the
dashboard reports that it wasn't delivered. You can still change the assignment while offline.

## 5. Troubleshooting

| Symptom | Check |
|---|---|
| Setup screen says all-files access not granted | `adb shell appops set com.notglossy.showrunner MANAGE_EXTERNAL_STORAGE allow` |
| "Reconnecting…" overlay | Shows after 2 min without a heartbeat ack or when the page fails to load. It lists the server URL and device ID and retries with 5–60 s backoff. Check the server is reachable from the device: `adb shell curl -s http://<server>:3000/api/health` |
| Page or heartbeat HTTP 401 | The app re-registers automatically. If it persists, check `DEVICE_SHARED_SECRET` matches the config. On a server without a secret, a claimed display that lost its token cannot re-register on its own (see the known limitation below): delete it in the dashboard (Devices → trash, or the display’s actions menu on mobile), open **Add a display**, and it registers again with a new pairing code within about 30 seconds; claim it again. |
| "Registration is closed" | The server has no `DEVICE_SHARED_SECRET` and the dashboard's registration window is not open: Devices → **Add a display**, then tap Connect again (or wait: the app retries on its own) within 10 minutes. |
| Inspect the page | Debug builds enable WebView debugging: `adb forward tcp:9222 localabstract:$(adb shell cat /proc/net/unix \| grep -oE 'webview_devtools_remote_[0-9]+' \| head -1)` then open `chrome://inspect` (or `http://localhost:9222/json`). |
| adb says `unauthorized` (`adb devices`, or `install.sh` reports it) | The device has not accepted this computer's adb key: the dialog was declined, adb's key changed, or authorizations were revoked. Accept the "Allow USB debugging?" dialog on the device with "Always allow", leaving the kiosk (exit menu) if the dialog is hidden behind it. Still nothing: `adb kill-server && adb connect <device-ip>:5555`, or Developer options → Revoke USB debugging authorizations, then reconnect. Seen on the Echo: over Wi-Fi no dialog appeared at all, even with Android settings in front; plugging in USB brought the dialog up, and after accepting it there the same computer connected over Wi-Fi too. A computer approved months earlier had to be approved again (Android 11 forgets adb keys unused for 7 days unless Developer options → **Disable adb authorization timeout** is on; the timeout is the likely cause, not confirmed). |
| Device went back to pairing | It was deleted on the server, or now points at a different server; claim it there. |
| `am force-stop` does nothing / "intent has been delivered to currently running top-most instance" | Strict mode is on, or the app is already running. Reconfigure with intent extras (step 3) or `adb reboot`. |
| Launcher3 shows after a reboot | Check the Home role (`adb shell dumpsys role \| grep -A2 role.HOME`) and that the `SYSTEM_ALERT_WINDOW` app op is allowed (step 2); the boot receiver needs it to bring ShowRunner forward. |
| Can't get out of the kiosk | Hold the top-left corner 3 s. Forgot the PIN? Remove it in dashboard → Settings, or use the dashboard's Open exit menu command. |
| Moving to a new server | Exit menu → **Change server…**, or `adb shell am start -n com.notglossy.showrunner/.MainActivity --es serverUrl http://<new-server>:3000 --es sharedSecret <secret>`, then claim the new pairing code in that server's dashboard. Extras outrank an older `config.json`, but a config file pushed *later* wins, so update or delete the file too if you keep using it. |
| `adb connect` says "No route to host" but the port is open (`nc -z <device-ip> 5555` succeeds) | Seen on macOS: the running adb server could not reach the Echo while a fresh one could. Use a second server: `adb -P 5038 connect <device-ip>:5555`, then `adb -P 5038 …` for every command. |
| Screen stays awake after uninstalling | `adb shell settings put global stay_on_while_plugged_in 0` |

**Known limitation, app 0.2 and older:** the app keeps its device token in memory only, so after a
reboot it registers from scratch. That works with `DEVICE_SHARED_SECRET` set (the secret is enough)
but not on a server without one, where a claimed display can only re-register with its token.
Keep the secret set until every display runs app 0.3 or later, which persists the token; the server
logs a warning at startup when the secret is unset.

## 6. After setup: turn network adb off

> **ROM v0.3 and later (2026-04-18 onwards): clearing the property below is not enough.** The ROM now offers
> adb over the network whenever USB debugging is on. On v0.7, `/vendor/etc/init/hw/init.mt8163.rc` sets
> `service.adb.tcp.port` to 5555 at startup whatever `persist.adb.tcp.port` says. Turning **USB debugging** off
> in Developer options should close the port (and stops USB adb too), but this has not been tested. Reboot and
> check from another computer: `nc -z <device-ip> 5555` must fail.

The rest of this section was written for and tested on ROM v0.2.

Step 1 leaves adb listening on TCP 5555 across reboots with **Rooted debugging** on, which is more
than the display needs day to day: installs are more reliable over USB anyway. Once the display is
paired and showing a screen:

1. Settings → System → Developer options → **Rooted debugging**: off.
2. Stop the network listener and reboot:
   ```sh
   adb shell setprop persist.adb.tcp.port ''
   adb reboot
   ```
3. To update the app later, plug in USB and run `scripts/install.sh --serial <usb-serial> …`. Expect to
   accept the "Allow USB debugging?" dialog again if the computer has not connected for a while.

Checked on the Echo Show (2026-12-13, LineageOS 18.1-20251108): `ro.adb.secure` is `1` and the
display refused a computer whose key it had not approved (`adb devices` showed `unauthorized`, no
shell), so an open port 5555 alone does not give a LAN client a shell. `persist.adb.tcp.port` was
`5555`.

Clearing the property was tested the same day: after the reboot `persist.adb.tcp.port` was empty,
nothing listened on 5555 (`adb connect <device-ip>:5555` gave "Connection refused"), USB adb still
worked and the kiosk came back on its own. To turn network adb back on, over USB:

```sh
adb shell setprop persist.adb.tcp.port 5555
adb reboot
```

If you keep network adb on, do not approve an "Allow USB debugging?" prompt you did not cause: any
LAN client can connect to the port and ask for one.

## 7. Update LineageOS

ROM builds are published at <https://github.com/amazon-oss/releases/releases> (tags `lineage-18.1-crown-v*`); the
changelog is in the
[XDA ROM thread](https://xdaforums.com/t/rom-unofficial-11-crown-lineageos-18-1-for-the-amazon-echo-show-8-2019.4766709/).
Its update notes say to install over the existing system **without wiping**. As of 2026-12-22 there
is no newer Android version for this device.

Done on the Echo on 2026-12-22, from v0.2 to v0.7 with TWRP 3.2.3-0 (built 2025-11-04). ShowRunner, its pairing, the
Home role and the app ops all survived. Use USB, and don't unplug the Echo while it is being written.

1. **Download** the `crown` ZIP and compare `shasum -a 256 <rom>.zip` with the hash on the release page.
2. **Back up.** `adb reboot recovery` starts TWRP. Unmount data, then copy the partitions the update writes
   (`system`, `boot`) and `userdata`:
   ```sh
   adb shell 'umount /sdcard; umount /data; umount /cache; grep mmcblk /proc/mounts'   # should print nothing
   for part in boot system userdata; do
     adb exec-out "dd if=/dev/block/platform/soc/by-name/$part bs=1048576 2>/dev/null | gzip -1" > $part.img.gz
     gzip -t $part.img.gz && gzip -dc $part.img.gz | wc -c          # must equal the size printed next
     adb shell "blockdev --getsize64 /dev/block/platform/soc/by-name/$part"
   done
   ```
   About 1.5 GB in total. `userdata` contains the device token and saved Wi-Fi passwords: keep it private. TWRP's
   `adb shell` always exits 0, so check the output, not the exit code.
3. **Install:**
   ```sh
   adb shell twrp sideload        # keep this running; in a second terminal:
   adb sideload <rom>.zip         # took about 3.5 minutes
   adb shell 'grep -E "script succeeded|Updater process|E[0-9]{4}:" /tmp/recovery.log'   # want RC=0
   adb reboot
   ```
   `adb sideload` can stop at about 47% and still be a success; the log decides.
4. **Check:** `ro.lineage.version` is the new build, the kiosk is in front, and `adb shell dumpsys webviewupdate` shows
   WebView 139 or newer. If USB adb does not come back, try network adb: it was up first here.

**`amonet` (the unlock and TWRP package) was not updated.** v0.7 booted with the older unlock. The ROM thread asks for
the latest TWRP, but the `amonet` ZIP rewrites the preloader, LK and TEE partitions, and a failure there can brick the
Echo permanently. The ROM ZIP writes only `system` and `boot`. Read the
[unlock thread](https://xdaforums.com/t/unlock-root-twrp-unbrick-amazon-echo-show-8-1st-gen-2019-crown.4766687/)
before deciding to update it.

What changed for ShowRunner between v0.2 and v0.7 (from the changelog; not measured here):

- **Microphones:** better recording quality, and Settings → Sound → **Microphone processing**: Voice (default, echo and
  noise cancellation), Far-field (all microphones, for wake words and speech recognition) or Off (raw).
- **Bluetooth address:** now the device's own instead of one shared by every unit, so paired devices need pairing again.
- **Brightness:** the light sensor reports correct values and the lowest level matches Fire OS. Recheck tuned settings.
- **Reliability:** fixes for Wi-Fi disconnects, audio failing after 2-3 days, and rare hangs during boot.
- **Ethernet and USB audio** work through the micro-USB port.
