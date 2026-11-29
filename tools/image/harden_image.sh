#!/bin/bash
# Usage: harden_image.sh system.img [kvm_app]   (optional app is baked into the image)
# Edits an extracted PicoKVM system.img in place (debugfs; no root/mount needed).
set -euo pipefail
IMG="${1:?usage: $0 system.img [kvm_app]}"; APP="${2:-}"; D="$(cd "$(dirname "$0")" && pwd)/files"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
# locked root password (key-only access), everything else unchanged
debugfs -R "dump /etc/shadow $T/shadow" "$IMG" 2>/dev/null
debugfs -R "dump /oem/usr/bin/RkLunch.sh $T/RkLunch.sh" "$IMG" 2>/dev/null
# run the one-time app installer right before the app is launched (userdata is mounted by then)
grep -q S58installapp "$T/RkLunch.sh" || sed -i 's#^\(\s*\)chmod +x /userdata/picokvm/bin/kvm_app#\1[ -x /etc/init.d/S58installapp ] \&\& /etc/init.d/S58installapp start\n&#' "$T/RkLunch.sh"
grep -q S58installapp "$T/RkLunch.sh" || { echo "failed to patch RkLunch.sh" >&2; exit 1; }
sed -i 's#^root:[^:]*:#root:!:#' "$T/shadow"
{
 for b in frpc zerotier-one cloudflared easytier-core easytier-cli kvm_vpn; do echo "rm /usr/bin/$b"; done
 for b in telnetd inetd sshd crond collectd collectdmon collectdctl collectd-tg; do echo "rm /usr/sbin/$b"; done
 for i in S50telnet S50sshd S05avahi-setup.sh S90collectd; do echo "rm /etc/init.d/$i"; done  # Tailscale SSH replaces sshd; no mDNS/collectd
 echo "rm /etc/init.d/S35iptables"
 echo "rm /etc/iptables.conf"
 for f in S35firewall S60tailscale; do
   echo "write $D/$f /etc/init.d/$f"; echo "sif /etc/init.d/$f mode 0100755"
 done
 echo "rm /etc/init.d/S58installapp"
 echo "write $D/S58installapp /etc/init.d/S58installapp"; echo "sif /etc/init.d/S58installapp mode 0100755"
 echo "rm /oem/usr/bin/RkLunch.sh"
 echo "write $T/RkLunch.sh /oem/usr/bin/RkLunch.sh"; echo "sif /oem/usr/bin/RkLunch.sh mode 0100755"
 if [ -n "$APP" ]; then
   echo "mkdir /usr/share/picokvm"; echo "rm /usr/share/picokvm/kvm_app"
   echo "write $APP /usr/share/picokvm/kvm_app"; echo "sif /usr/share/picokvm/kvm_app mode 0100755"
 fi
 echo "rm /etc/ssh/sshd_config"
 echo "write $D/sshd_config /etc/ssh/sshd_config"; echo "sif /etc/ssh/sshd_config mode 0100600"
 echo "rm /etc/shadow"
 echo "write $T/shadow /etc/shadow"; echo "sif /etc/shadow mode 0100600"
} > "$T/cmds"
debugfs -w -f "$T/cmds" "$IMG" 2>&1 | grep -viE "^debugfs:|^$" || true
e2fsck -fn "$IMG" | tail -2
e2fsck -fn "$IMG" >/dev/null || { echo "filesystem check FAILED" >&2; exit 1; }
