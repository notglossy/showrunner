# Running ShowRunner

Backups, upgrades, recovery and a hardening checklist for the server and the display.
Device preparation is in [device-setup.md](device-setup.md); the threat model is in
[SECURITY.md](../SECURITY.md).

## What is on the data volume

Everything the server knows lives on the `showrunner-data` volume, mounted at `/data`:

| Path | Holds |
|---|---|
| `/data/showrunner.db` (plus `-wal` and `-shm` while running) | Screens, playlists, displays and their pairing, device logs, dashboard settings, the exit PIN hash |
| `/data/fonts/` | Fonts downloaded in the Design section |

Your `.env` is not on the volume: keep a copy of it with the backup. If the volume is lost, every
display has to be deleted and claimed again, and every screen you wrote is gone.

## Back up

The database runs in SQLite WAL mode, so a copy of `showrunner.db` alone, taken while the server
runs, can miss recent writes. Stop the container first; displays show a "Reconnecting" overlay
while it is down and recover on their own.

Run these in the folder that holds `docker-compose.yml`:

```sh
docker compose stop
docker compose run --rm --no-deps -T --entrypoint tar showrunner -czf - -C /data . > showrunner-data.tgz
docker compose start
```

The archive holds the database and the fonts. Store it with a copy of `.env`.

To keep individual screens as files as well, pull them through the admin API
([api.md](api.md)): `GET /api/screens` lists them and `GET /api/screens/:id` returns the template
in `screen.html`.

## Restore

On the same or a new host, with `docker-compose.yml`, `.env` and the archive in one folder:

```sh
docker compose stop
docker compose run --rm --no-deps -T --entrypoint sh showrunner \
  -c 'rm -f /data/showrunner.db* && tar -xzf - -C /data' < showrunner-data.tgz
docker compose up -d
```

Displays reconnect with the tokens they already hold, as long as the server keeps the same
address. If the address changes, point each display at the new one from its exit menu
(**Change server…**) and claim it again.

## Upgrade

1. Back up (above). Migrations run when the new version starts, and there is no downgrade path.
2. Set `SHOWRUNNER_VERSION` in `.env` to the new release tag, then
   `docker compose pull && docker compose up -d`.
3. Install the APK from the same release on each display
   ([device-setup.md](device-setup.md#installing-a-published-release)). A release carries both
   halves; keep them on the same version.
4. In the dashboard, press **Reload page** on each display that shows a single screen. A display in a
   playlist picks up the new page at its next rotation; one on a single screen keeps the old page
   until it is reloaded.

Read the release notes first. Two changes in the release after `v0.3.0-beta.6` affect existing
installs:

- **The server refuses to start while `ADMIN_PASSWORD` or `DEVICE_SHARED_SECRET` is `change-me`**
  (the placeholder older `.env.example` files shipped). Set your own `ADMIN_PASSWORD`. Either
  blank `DEVICE_SHARED_SECRET`, so displays register only while **Add a display** is open (needs
  app 0.3 or later on every display), or replace it with `openssl rand -hex 32` and put the same
  value in each display's `config.json`.
- **Built-in screens are read-only.** On the first start, any built-in you edited is copied to a
  screen named "<name> (your edits)", and the displays and playlists that used it are moved to the
  copy. The built-in itself returns to the shipped template.

One change after `v0.3.0-beta.7`:

- **The server answers only to host names it expects.** IP addresses, `localhost`, single-word
  names (`http://nas:3000`) and names ending in `.local`, `.lan` or `.home.arpa` work as before.
  Any other name, for example `dashboard.example.com`, gets `421 Misdirected Request` until you
  add it to `ALLOWED_HOSTS` in `.env` (comma-separated; `.example.com` allows every subdomain) and
  restart. Check the address your displays use too (the server URL in the kiosk's setup screen or
  `config.json`): a display on a refused name shows "Reconnecting". Set `ALLOWED_HOSTS` *before*
  upgrading; it is ignored by older versions. A refused name is logged once in
  `docker compose logs showrunner`.

## Recover

| Situation | What to do |
|---|---|
| Forgot the admin password | Set a new `ADMIN_PASSWORD` in `.env` and run `docker compose up -d`. This also signs out every browser. |
| A browser or script you no longer trust was signed in | Change `ADMIN_PASSWORD`. **Log out** only clears the browser you press it in; a copied session stays valid for 30 days otherwise. |
| "Too many failed attempts" at login | Ten wrong passwords within a minute pause password checks for 30 seconds, for everyone. Wait and try again; an already signed-in browser keeps working. |
| Forgot the exit PIN | Remove it in dashboard → Settings, or send **Open exit menu** from the display's page. |
| A claimed display shows "Reconnecting" with HTTP 401 | It lost its token (reinstall, or the server address changed). Delete it in the dashboard, open **Add a display**, and claim the new code. |
| Browser shows "ShowRunner does not answer to this host name" (HTTP 421), or displays went to "Reconnecting" after an upgrade | The address in use is a DNS name the server does not expect. Add it to `ALLOWED_HOSTS` in `.env` and restart, or use the IP address. |
| The server will not start | `docker compose logs showrunner` prints every invalid setting by name. |

## Hardening checklist

ShowRunner is built for one household on a trusted LAN. These steps keep it inside that model.

Server:

- [ ] **Set a long, random `ADMIN_PASSWORD`.** It is the only admin credential and also the API
      Bearer credential, so keep it out of shared scripts and shell history.
- [ ] **Leave `DEVICE_SHARED_SECRET` blank unless you need it.** Blank means displays can register
      only while **Add a display** is open. If you set one, generate it: `openssl rand -hex 32`.
- [ ] **Do not expose port 3000 to the internet.** No port forwarding and no public host. Docker
      publishes the port on every interface and bypasses most host firewalls; to bind one LAN
      address only, change the compose port mapping to `"192.168.x.y:3000:3000"`.
- [ ] **List only your own names in `ALLOWED_HOSTS`.** The Host check is what stops a web page
      from reaching the server by re-pointing its own domain at your LAN address (DNS rebinding).
      Do not add a wildcard for a domain you do not control.
- [ ] **Give the dashboard its own host name or IP address** if the host runs services you do not
      fully trust. Browsers send cookies to every port of a host, so those services receive your
      admin session cookie.
- [ ] **For remote access use a VPN.** All traffic is plain HTTP, including the admin password. If
      you put a TLS reverse proxy in front instead, it must send `X-Forwarded-Proto: https` (the
      session cookie is then marked Secure), and displays need a publicly trusted certificate: the
      app does not trust private CAs. A proxy must also pass the original `Host` or send
      `X-Forwarded-Host`; otherwise the dashboard can refuse to save with "Request came from another
      origin". Names in both headers are checked, so add the public name to `ALLOWED_HOSTS`. A proxy
      that rewrites `Host` and sends no `X-Forwarded-Host` hides the name the browser used, so the
      server cannot detect DNS rebinding: make that proxy answer only to your own name.
- [ ] **Pin the image.** Set `SHOWRUNNER_VERSION` to a release tag, not `beta`, and upgrade when a
      release announces security fixes. Each release's notes print the image digest.
- [ ] **Back up the data volume** (above) before every upgrade.
- [ ] **Use an approximate location.** The weather coordinates go to Open-Meteo and into the data
      every screen script can read. Two decimal places are enough for a forecast.

Displays and screens:

- [ ] **Open "Add a display" only while pairing.** Check the code against the one on the screen
      before claiming, and delete displays you do not recognise.
- [ ] **Treat screens as code.** Read AI-generated and pasted screens before saving them. A screen
      runs on the display with that display's identity. In the dashboard (editor preview and
      **Open live view**) it runs in a sandbox that cannot use your admin session.
- [ ] **Turn network adb off after setup**
      ([device-setup.md](device-setup.md#6-after-setup-turn-network-adb-off)).
- [ ] **Install the signed release APK**, not a debug build. Debug builds have WebView DevTools
      enabled. Update the app along with the server: apps up to `0.3.0-beta.7` let a screen's script
      read the display's token.
- [ ] **Set an exit PIN if you use strict mode**, and treat it as a convenience lock: it has no
      attempt limit. Keep a computer that is authorised for adb on the device.
- [ ] **Know where the shared secret lives.** With `install.sh --secret`, the secret sits in
      plaintext in `/sdcard/showrunner/config.json` on every display, readable over adb, and the
      file survives an uninstall. The app reads its server address from that file, so do not
      delete it; this is one more reason to leave `DEVICE_SHARED_SECRET` blank.
