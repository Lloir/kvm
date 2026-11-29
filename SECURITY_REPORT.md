# Luckfox PicoKVM firmware: security review summary

Scope: the Luckfox `kvm` source as received (commit `7777c7c` in the working copy) and the
`kvm_system` image v0.1.9 (`update_system.tar`). This is a code and configuration read plus
build checks. Nothing was tested on hardware. Closed binaries (`kvm_video`, `kvm_audio`,
`kvm_display`, `jetkvm_native`, Rockchip libraries) were not audited.

Status key: **Fixed** = changed in the patch set (`picokvm-patch/`), **Open** = not yet changed.

## High

| # | Finding | Impact | Status |
|---|---------|--------|--------|
| H1 | Updates verified by SHA-256 only, with the hash fetched from the same source as the file. An empty hash skipped verification entirely. The UI itself reports "Missing Signature File". | Anyone who can intercept or control the update source can ship firmware that runs as root on a device with keyboard, screen and media control of your machine. | **Fixed**: ed25519 detached signatures, empty hash refused, HTTPS-only source, verifier unit-tested. |
| H2 | `/debug/pprof/*` and `/metrics` registered with no authentication. | Information disclosure (goroutine and heap data, internals) to anyone who can reach the device. | **Fixed**: routes removed. |
| H3 | Websocket origin check disabled on the main, terminal and serial sockets (`InsecureSkipVerify: true`), with a root web terminal behind it. | A web page open in an authenticated browser could drive the device, including a root shell. | **Fixed**: same-origin enforced; terminal and serial are off unless `enable_web_terminal` is set. |
| H4 | Image runs `telnetd` at boot, ships one fixed root password hash (MD5-crypt) for every unit, allows SSH root login, and has an empty firewall. | Unencrypted remote root access with a shared, crackable credential. | **Fixed in the image tooling** (`tools/image/harden_image.sh`); not yet flashed or tested on hardware. |
| H5 | Closed `kvm_vpn` hardcodes `https://login.xedge.cc` as an alternative Tailscale control server (the "xEdge" toggle). | A third-party control server sees device identity and decides which nodes can reach the KVM. | **Fixed**: binary removed, Tailscale driven directly, option removed from backend and UI. |

## Medium

| # | Finding | Status |
|---|---------|--------|
| M1 | Outbound endpoints baked in: `cdn.picokvm.top`, 12 GitHub/Gitee release URLs with fallbacks, Google STUN, public EasyTier node `public.easytier.cn`, NTP and HTTP time probes to Google, Cloudflare, Microsoft, Apple and AWS. | **Fixed**: all removed; NTP defaults to `pool.ntp.org` only. |
| M2 | Update source accepted plain `http://` URLs. | **Fixed**: only `https://` accepted. |
| M3 | Supply chain: 180 npm packages pinned to `registry.npmmirror.com` in the lockfile. | **Fixed**: re-pointed to the official registry; all 634 packages passed their integrity hashes, so the content was identical. |
| M4 | mDNS announced the hostname on the LAN. | **Fixed**: not started. |
| M5 | Extra tunnel clients and daemons installed (ZeroTier, WireGuard, EasyTier, VNT, frp, Cloudflared, inetd, crond, collectd, avahi) enlarging the attack surface. | **Fixed**: removed from backend, UI and image tooling. |
| M6 | Auth cookie set without `Secure` or `SameSite`; the site is served over plain HTTP by default. | **Open**: recommend `SameSite=Strict`, and `Secure` once TLS is on. Mitigated for now by Tailscale-only reachability. |
| M7 | Rate limiting keys on `c.ClientIP()`, and the server does not call `SetTrustedProxies`, so a spoofed forwarding header can evade the limiter. | **Open**: set trusted proxies to none. |
| M8 | Single global auth token shared by all sessions (a new login replaces it); compared with `!=` rather than constant-time. | **Open**: per-session tokens and `subtle.ConstantTimeCompare`. |
| M9 | `noPassword` mode gives full unauthenticated control; the first visitor to `/device/setup` chooses the auth mode and password. | **Open**: require a setup token or disable `noPassword`. Mitigated by the Tailscale-only firewall once the device has joined the tailnet. |

## Low and informational

- `ulimit -c unlimited` with core dumps written to `/data`; dumps could contain secrets.
- Remote-mount and URL-check RPCs fetch caller-supplied URLs from the device (server-side request issues inside your network). Left as a feature; consider an allowlist.
- Closed binaries and Rockchip drivers cannot be reviewed from source; monitor outbound traffic at the router.
- File download paths use a `sanitizeFilename` helper that rejects `..` and absolute paths; looked adequate on read, not tested.

## Not verified

- Firewall rules (`-m state` module support) and the Tailscale boot script on real hardware.
- That the hardened `system.img` boots; it was built and passed a filesystem check only.
- Anything in the closed binaries.

## Recommended next steps

1. Flash and test the hardened image on a spare unit; keep UART/maskrom recovery ready.
2. Apply M6 to M9 (small code changes; I can add them to the patch set).
3. Revoke the Tailscale auth key that was pasted into chat, and use one-time keys.
4. Block the device's outbound traffic at your router except Tailscale and NTP.

## Addendum: findings specific to the newer `Lloir/kvm` revision (v0.1.4+dev)

| # | Finding | Status |
|---|---------|--------|
| A1 | OTA signature check is **fail-open**: a missing signature file, failed signature download, absent signature URL or empty hash all fall through to hash-only or no verification. Local package updates require no signature at all. | **Fixed**: fail-closed for remote and local updates. |
| A2 | `tools.go` / `installVpnTool` downloads and installs executables from a caller-supplied URL into `/userdata/vpn-tools` with no host allowlist, hash or signature check. | **Fixed**: removed with the VPN tooling. |
| A3 | Websocket origin check still disabled on the main, terminal and serial sockets; root web terminal always reachable when logged in. | **Fixed**: origin enforced; terminal opt-in. |
| A4 | Debug endpoints (pprof, metrics) are gated by developer mode plus a valid session. | Acceptable; left as is. |
| A5 | New MCP server on :8081 (API key, constant-time compare, body limit, same-origin CORS). It only opens when enabled with a key. | Left as is; keep it disabled unless needed and block 8081 on the LAN. |
| A6 | New sessions code replaces the single global token. | Not re-reviewed in depth; cookie `Secure`/`SameSite` and trusted-proxy settings should still be checked. |
