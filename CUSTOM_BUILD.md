# Hardened, Tailscale-only build

Changes versus upstream Luckfox `kvm` (default branch `luckfox`, v0.1.4+dev).

## Removed
- All update sources: `cdn.picokvm.top`, GitHub, Gitee, and the download-proxy prefix.
  Updates only come from a user-set **HTTPS** base URL or a local package.
- Google STUN default, Apple/AWS/Microsoft/Google/Cloudflare NTP defaults and the HTTP time
  probes (NTP defaults to `pool.ntp.org`).
- ZeroTier, WireGuard, EasyTier, VNT, frp, Cloudflared, NetBird, the closed `kvm_vpn` binary
  (it hardcodes `https://login.xedge.cc` as a Tailscale login server) and `tools.go`, a runtime
  installer that downloaded executables from a caller-supplied URL with no allowlist or
  signature check. Tailscale is driven directly via `tailscaled` + the `tailscale` CLI.
- mDNS announcements; the websocket origin-check bypass; npm lockfile pins to
  `registry.npmmirror.com` (re-pointed to the official registry, integrity hashes verified).
- The root web terminal / serial console is **off** unless `enable_web_terminal` is true.

## Updates are now fail-closed
Upstream verified a signature only if one was present (missing signature, failed signature
download or empty hash all fell through to hash-only or no check). Now a valid Ed25519 signature
**and** a matching SHA-256 are required, for remote and local packages.

    go run ./tools/sign keygen release.key           # prints the HEX public key
    make OTA_PUBLIC_KEY=<hex public key>             # embeds it via -ldflags
    go run ./tools/sign sign release.key kvm_app     # writes kvm_app.sig (raw 64 bytes)
    go run ./tools/sign sign release.key update_system.zip

Local packages need `kvm_app`, `kvm_app.sha256`, `kvm_app.sig` (and the `update_system.zip*`
equivalents). With no key built in, every update is refused.

## Build
    cd ui && npm install && npx vite build --mode=device --emptyOutDir   # -> ../static
    cd .. && CGO_ENABLED=0 GOOS=linux GOARCH=arm GOARM=7 go build -trimpath -ldflags="-s -w" ./cmd

## Signing setup (one time)
The hardened app refuses any update that is not signed with your key, and an app built without a
key cannot accept any signed update either, so the key must be in the app BEFORE you need it.

1. Generate a key pair on your own machine (needs Go). The private key never leaves it, except
   as the CI secret below. Do not commit it.

       go run ./tools/sign keygen release.key     # prints the PUBLIC key (hex)

2. In the GitHub repo: Settings > Secrets and variables > Actions
   - Variables > `OTA_PUBLIC_KEY` = the hex printed above
   - Secrets   > `OTA_SIGNING_KEY` = the contents of `release.key` (one line of hex)
3. Run the `ci` workflow (push to `luckfox`, or "Run workflow"). The `picokvm-hardened` artifact is
   then built SIGNED: `kvm_app.sig` and `update_system.zip.sig` are included, and CI verifies both
   against the public key, so a mismatched pair fails in CI rather than on the device.
4. A device that is already running a build WITHOUT the key must be reflashed once with this
   build (the baked app is reinstalled on first boot because its hash differs). After that, upload
   the signed artifact in Settings > Version (local) for every later update.

Back up `release.key` somewhere safe: if it is lost, signed updates stop working and you must
reflash with a new key.

## Hardened system image
    tools/image/harden_image.sh system.img
Removes telnet/sshd/inetd/crond/collectd/avahi and the extra VPN binaries, locks the root
password, installs `S35firewall` (owns only the `PK_BASE` chain, so the app's `KVM_UI_*` chains
are never flushed) and `S60tailscale`. SSH is Tailscale SSH only. Repack `update_system.tar`
afterwards. Not yet tested on hardware.

## First boot
No secrets are baked in. Until the device joins your tailnet the web UI is reachable on the LAN
(80/443) so you can paste a Tailscale auth key (Settings -> Access). Use a one-time, short-expiry
key. Once connected the LAN window closes; logging out reopens it. Recovery: UART / maskrom.

## Not covered
Closed Rockchip libraries and the `kvm_video/audio/display` binaries cannot be audited from
source. The MCP server (port 8081, API-key protected, opt-in) and the iptables UI are upstream
features and were left as is; block unexpected outbound traffic at your router.
