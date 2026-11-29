#!/bin/bash
# Usage: harden_image.sh system.img
# Edits an extracted PicoKVM system.img in place (debugfs; no root/mount needed).
set -euo pipefail
IMG="${1:?usage: $0 system.img}"; D="$(cd "$(dirname "$0")" && pwd)/files"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
# locked root password (key-only access), everything else unchanged
debugfs -R "dump /etc/shadow $T/shadow" "$IMG" 2>/dev/null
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
 echo "rm /etc/ssh/sshd_config"
 echo "write $D/sshd_config /etc/ssh/sshd_config"; echo "sif /etc/ssh/sshd_config mode 0100600"
 echo "rm /etc/shadow"
 echo "write $T/shadow /etc/shadow"; echo "sif /etc/shadow mode 0100600"
} > "$T/cmds"
debugfs -w -f "$T/cmds" "$IMG" 2>&1 | grep -viE "^debugfs:|^$" || true
e2fsck -fn "$IMG" | tail -2
