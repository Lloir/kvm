import React from "react";
import { useReactAt } from "i18n-auto-extractor/react";
import NetworkSVG from "@assets/second/network.svg?react";

import { useVpnStore } from "@/hooks/stores";
import { StatusPanel, StatusPanelRow } from "@/layout/core/bar_bottom/StatusPanel";

export interface RemoteStatusPanelProps {
  tailScaleState?: string;
  /** Kept for the callers that mount the drawer without showing it. */
  active?: boolean;
}

const STATE_LABEL: Record<string, string> = {
  connected: "Needs login",
  logined: "Connected",
  connecting: "Connecting",
  disconnected: "Disconnected",
  closed: "Stopped",
};

const GREEN = "rgba(0, 205, 27, 1)";
const GREY = "rgba(205, 205, 205, 1)";

function tunnelUp(state?: string) {
  return state === "logined";
}

// remoteIconColor colors the network icon in front of the Remote button: green when
// the device is on the tailnet. Tailscale is the only remote-access path in this build.
export function remoteIconColor(tailScaleState?: string) {
  return tunnelUp(tailScaleState) ? GREEN : GREY;
}

export default function RemoteStatusPanel({ tailScaleState }: RemoteStatusPanelProps) {
  const { $at } = useReactAt();
  const up = tunnelUp(tailScaleState);
  const tailScaleIP = useVpnStore(state => state.tailScaleIP);

  return (
    <StatusPanel
      icon={<NetworkSVG fontSize={14} style={{ color: remoteIconColor(tailScaleState) }} />}
      title={$at("Remote Access")}
      badge={{ text: up ? "Up" : "Off", tone: up ? "ok" : "idle" }}
      minWidth={260}
    >
      <StatusPanelRow
        key="tailscale"
        dotColor={up ? GREEN : GREY}
        label={$at("TailScale")}
        value={up && tailScaleIP ? tailScaleIP : $at(STATE_LABEL[tailScaleState || ""] || "Unknown")}
        dim={!up}
      />
    </StatusPanel>
  );
}

// RemoteStatusPanelConnected is the store-bound variant used by the mobile drawer.
export function RemoteStatusPanelConnected() {
  const tailScaleState = useVpnStore(state => state.tailScaleConnectionState);
  return <RemoteStatusPanel tailScaleState={tailScaleState} />;
}
