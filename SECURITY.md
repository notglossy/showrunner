# Security Policy

ShowRunner is a single-user, self-hosted LAN dashboard. There is no hosted
service and no multi-user threat model: the whole admin surface is one
`ADMIN_PASSWORD`. A display registers either with `DEVICE_SHARED_SECRET` (when set) or
while the dashboard's registration window is open; after that it holds a per-device
token, and a claimed display can only be re-registered with that token (or the shared
secret, when one is set).

## Supported versions

The latest [release](https://github.com/notglossy/showrunner/releases) only: the
`ghcr.io/notglossy/showrunner` image and the APK it ships with. Fixes arrive as a new release;
update by changing `SHOWRUNNER_VERSION` and pulling. There are no release branches.

## Reporting a vulnerability

Report privately through GitHub: the repository's **Security** tab → **Report a vulnerability**.
Please do not open a public issue for a vulnerability. Include:

- what an attacker on the LAN (or with dashboard access) can do,
- steps to reproduce against a default `docker compose` install,
- whether the Android shell, the server, or the kiosk runtime is affected.

Do not include secrets, device tokens, or pairing codes in reports.

## What ShowRunner trusts

- **The LAN.** The server speaks plain HTTP on port 3000 and is not meant to face the internet.
  The admin password, session cookie and device tokens cross the LAN unencrypted. Ten wrong
  passwords within a minute pause password checks for 30 seconds; that slows guessing, it does not
  make a weak password safe. Requests for a host name the server does not expect are refused, so
  a web page cannot reach it by pointing its own domain at your LAN address.
- **Other services on the same host name.** Browsers do not separate cookies by port, so a service at
  `http://nas:8096` receives the session cookie of a dashboard at `http://nas:3000`. Its pages cannot make
  changes through your session (cross-origin writes are refused), but the service itself could reuse the
  cookie. Give ShowRunner its own host name or IP address if you do not trust everything on that host.
- **Screens are code.** A screen is HTML, CSS and JavaScript that you, an AI model or someone
  else's template wrote. In the dashboard, the editor preview and **Open live view** run it in a
  sandboxed frame without your session. On a display it runs with that display's identity: it can
  read the data sent to the display (including the weather location) and can make network
  requests. It cannot read the display's token or register as it, so that access ends when you remove
  the screen. Read generated or pasted screens before you assign them. The checks shown after AI generation are a lint, not a sandbox.
- **adb on the display.** Device setup enables adb, and a host that adb has authorised controls
  the display completely. Turn network adb off after setup (`docs/device-setup.md`, step 6).

`docs/operations.md` has a hardening checklist.

## Scope notes

- Physical access to the Echo Show or the Docker host is out of scope: anyone there already owns
  the kiosk. An attacker who is merely on the same LAN is in scope for reaching admin access or
  another display's identity without a credential; sniffing or tampering with the plain-HTTP
  traffic is a known limit, not a finding.
- AI screen generation proxies your configured provider with your key; key
  handling is between you and that provider.
