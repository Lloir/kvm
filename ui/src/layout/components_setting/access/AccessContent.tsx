import { useLoaderData } from "react-router-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button as AntdButton, Select ,Checkbox} from "antd";
import {useReactAt} from 'i18n-auto-extractor/react'
import { isMobile } from "react-device-detect";

import api from "@/api";
import { SettingsPageHeader } from "@components/Settings/SettingsPageheader";
import { GridCard } from "@components/Card";
import { Button } from "@components/Button";
import { InputFieldWithLabel } from "@components/InputField";
import { SettingsSectionHeader } from "@components/Settings/SettingsSectionHeader";
import { useDeviceUiNavigation } from "@/hooks/useAppNavigation";
import notifications from "@/notifications";
import { DEVICE_API } from "@/ui.config";
import { useJsonRpc } from "@/hooks/useJsonRpc";
import { isOnDevice } from "@/main";
import { TextAreaWithLabel } from "@components/TextArea";
import { LocalDevice } from "@/layout/index.pc";
import { SettingsItem } from "@components/Settings/SettingsView";
import { useVpnStore, useLocalAuthModalStore } from "@/hooks/stores";
import { LogDialog } from "@components/LogDialog";
import { Dialog } from "@/layout/components_setting/access/auth";
import AutoHeight from "@components/AutoHeight";
import FirewallSettings from "./FirewallSettings";
import WebRtcServersSettings from "./WebRtcServers";
import LoadingSpinner from "@components/LoadingSpinner";

export interface TailScaleResponse {
  state: string;
  loginUrl: string;
  ip: string;
}

export interface ZeroTierResponse {
  state: string;
  networkID: string;
  ip: string;
}

export interface FrpcResponse {
  running: boolean;
}

export interface EasyTierRunningResponse {
  running: boolean;
}

export interface EasyTierResponse {
  name: string;
  secret: string;
  node: string;
}

export interface VntRunningResponse {
  running: boolean;
}

export interface VntResponse {
  config_mode: string;
  token: string;
  device_id: string;
  name: string;
  server_addr: string;
  config_file: string;
  model?: string;
  password?: string;
}

export interface CloudflaredRunningResponse {
  running: boolean;
}


export interface VpnAutoStartStatusResponse {
  tool: string;
  status: string;
  attempts: number;
  maxRetries: number;
  lastError: string;
}






export interface WireguardStatus {
  running: boolean;
}

export interface WireguardConfig {
  network_name: string;
  config_file: string;
}



export interface TLSState {
  mode: "self-signed" | "custom" | "disabled";
  certificate?: string;
  privateKey?: string;
}

const loader = async () => {
  if (isOnDevice) {
    const status = await api
      .GET(`${DEVICE_API}/device`)
      .then(res => res.json() as Promise<LocalDevice>);
    return status;
  }
  return null;
};

export default function SettingsAccessIndex() {
  const [openDialog, setOpenDialog] = useState(false);
  
  if (openDialog) {
    return <Dialog onClose={() => setOpenDialog(false)} />;
  }

  return <AccessContent setOpenDialog={setOpenDialog} />;
}

function AccessContent({ setOpenDialog }: { setOpenDialog: (open: boolean) => void }) {
  const { $at }= useReactAt();
  const loaderData = useLoaderData() as LocalDevice | null;
  const { setModalView } = useLocalAuthModalStore();
  const [send] = useJsonRpc();

  const [dataLoaded, setDataLoaded] = useState(false);
  const [deviceId, setDeviceId] = useState<string | null>(null);

  const [tlsMode, setTlsMode] = useState<string>("disabled");
  const [tlsCert, setTlsCert] = useState<string>("");
  const [tlsKey, setTlsKey] = useState<string>("");

  const [activeTab, setActiveTab] = useState("tailscale");
  const [tsAuthKey, setTsAuthKey] = useState("");
  const [vpnAutoStartStatusMap, setVpnAutoStartStatusMap] = useState<Record<string, VpnAutoStartStatusResponse>>({});
  const vpnAutoStartLogRef = useRef<Record<string, string>>({});
    
  const tailScaleConnectionState = useVpnStore(state => state.tailScaleConnectionState);
  const tailScaleLoginUrl = useVpnStore(state => state.tailScaleLoginUrl);
  const tailScaleIP = useVpnStore(state => state.tailScaleIP);
  const setTailScaleConnectionState = useVpnStore(state => state.setTailScaleConnectionState);
  const setTailScaleLoginUrl = useVpnStore(state => state.setTailScaleLoginUrl); 
  const setTailScaleIP = useVpnStore(state => state.setTailScaleIP);
  const [tailScaleStatusLoading, setTailScaleStatusLoading] = useState(false);
  const [tailScaleActionLoading, setTailScaleActionLoading] = useState(false);
  
  const [tempNetworkID, setTempNetworkID] = useState("");
  const [isDisconnecting, setIsDisconnecting] = useState(false);
 
  const activeVpnAutoStartStatus = activeTab === "tailscale" ? vpnAutoStartStatusMap.tailscale : undefined;

  // Function to update TLS state - accepts a mode parameter
  const updateTlsState = useCallback(
    (mode: string, cert?: string, key?: string) => {
      const state = { mode } as TLSState;
      if (cert && key) {
        state.certificate = cert;
        state.privateKey = key;
      }

      send("setTLSState", { state }, resp => {
        if ("error" in resp) {
          notifications.error(
            `Failed to update TLS settings: ${resp.error.data || "Unknown error"}`,
          );
          return;
        }

        notifications.success("TLS settings updated successfully");
      });
    },
    [send],
  );

  // Handle TLS mode change
  const handleTlsModeChange = (value: string) => {
    setTlsMode(value);

    // For "disabled" and "self-signed" modes, immediately apply the settings
    if (value !== "custom") {
      updateTlsState(value);
    }
  };

  const handleTlsCertChange = (value: string) => {
    setTlsCert(value);
  };

  const handleTlsKeyChange = (value: string) => {
    setTlsKey(value);
  };

  // Update the custom TLS settings button click handler
  const handleCustomTlsUpdate = () => {
    updateTlsState(tlsMode, tlsCert, tlsKey);
  };

  // Fetch device ID and cloud state on component mount
  useEffect(() => {
    let pending = 2;
    const checkDone = () => {
      pending--;
      if (pending <= 0) setDataLoaded(true);
    };

    send("getTLSState", {}, resp => {
      if ("error" in resp) {
        console.error(resp.error);
      } else {
        const tlsState = resp.result as TLSState;
        setTlsMode(tlsState.mode);
        if (tlsState.certificate) setTlsCert(tlsState.certificate);
        if (tlsState.privateKey) setTlsKey(tlsState.privateKey);
      }
      checkDone();
    });

    send("getDeviceID", {}, resp => {
      if ("error" in resp) {
        console.error(resp.error);
      } else {
        setDeviceId(resp.result as string);
      }
      checkDone();
    });
  }, [send]);

  const getVpnAutoStartStatus = useCallback(() => {
    send("getVpnAutoStartStatus", {}, resp => {
      if ("error" in resp) return;
      setVpnAutoStartStatusMap((resp.result as Record<string, VpnAutoStartStatusResponse>) || {});
    });
  }, [send]);

  useEffect(() => {
    getVpnAutoStartStatus();
    const timer = setInterval(() => {
      getVpnAutoStartStatus();
    }, 5000);
    return () => {
      clearInterval(timer);
    };
  }, [getVpnAutoStartStatus]);

  useEffect(() => {
    Object.values(vpnAutoStartStatusMap).forEach(status => {
      if (status.status !== "retrying" && status.status !== "failed") return;
      const logKey = `${status.status}:${status.attempts}:${status.lastError}`;
      if (vpnAutoStartLogRef.current[status.tool] === logKey) return;
      vpnAutoStartLogRef.current[status.tool] = logKey;
      console.error("VPN auto start failed", {
        tool: status.tool,
        status: status.status,
        attempts: status.attempts,
        maxRetries: status.maxRetries,
        lastError: status.lastError,
      });
    });
  }, [vpnAutoStartStatusMap]);

  const normalizeTailScaleState = useCallback((state?: string) => {
    if (["closed", "connecting", "connected", "disconnected", "logined"].includes(state || "")) {
      return state as "closed" | "connecting" | "connected" | "disconnected" | "logined";
    }
    return "disconnected";
  }, []);

  const applyTailScaleResult = useCallback((result: TailScaleResponse) => {
    setTailScaleConnectionState(normalizeTailScaleState(result.state));
    setTailScaleLoginUrl(result.loginUrl || "");
    setTailScaleIP(result.ip || "");
  }, [normalizeTailScaleState, setTailScaleConnectionState, setTailScaleIP, setTailScaleLoginUrl]);

  const handleTailScaleLogin = useCallback(() => {
    setTailScaleConnectionState("connecting");
    setTailScaleActionLoading(true);

    send("loginTailScale", { authKey: tsAuthKey }, resp => {
      setTsAuthKey("");
      if ("error" in resp) {
        setTailScaleActionLoading(false);
        notifications.error(
          `Failed to login TailScale: ${resp.error.data || "Unknown error"}`,
        );
        setTailScaleConnectionState("closed");
        setTailScaleLoginUrl("");
        setTailScaleIP("");
        return;
      }
      applyTailScaleResult(resp.result as TailScaleResponse);
      setTailScaleActionLoading(false);
    });
  }, [applyTailScaleResult, send, tsAuthKey]);

  const getTailScaleStatus = useCallback((silent = false) => {
    if (!silent) {
      setTailScaleStatusLoading(true);
    }
    send("getTailScaleSettings", {}, resp => {
      if ("error" in resp) {
        setTailScaleActionLoading(false);
        if (!silent) {
          setTailScaleStatusLoading(false);
          notifications.error(`Failed to get TailScale status: ${resp.error.data || "Unknown error"}`);
        }
        return;
      }
      applyTailScaleResult(resp.result as TailScaleResponse);
      setTailScaleActionLoading(false);
      if (!silent) {
        setTailScaleStatusLoading(false);
      }
    });
  }, [applyTailScaleResult, send]);

  const tailScaleBusy = tailScaleStatusLoading || tailScaleActionLoading || tailScaleConnectionState === "connecting";

  const handleTailScaleLogout = useCallback(() => { 
    setIsDisconnecting(true);
    setTailScaleActionLoading(true);
    send("logoutTailScale", {}, resp => {
      if ("error" in resp) {
        notifications.error(
          `Failed to logout TailScale: ${resp.error.data || "Unknown error"}`,
        );  
        setIsDisconnecting(false);
        setTailScaleActionLoading(false);
        return;
      }
      setTailScaleConnectionState("disconnected"); 
      setTailScaleLoginUrl("");
      setTailScaleIP("");  
      setIsDisconnecting(false);
      getTailScaleStatus();
    });
  },[getTailScaleStatus, send, setTailScaleConnectionState, setTailScaleIP, setTailScaleLoginUrl]);

  const handleTailScaleCancel = useCallback(() => { 
    setIsDisconnecting(true);
    setTailScaleActionLoading(true);
    send("cancelTailScale", {}, resp => {
      if ("error" in resp) {
        notifications.error(
          `Failed to cancel TailScale: ${resp.error.data || "Unknown error"}`,
        );  
        setIsDisconnecting(false);
        setTailScaleActionLoading(false);
        return;
      }
      setTailScaleConnectionState("disconnected"); 
      setTailScaleLoginUrl("");
      setTailScaleIP("");  
      setIsDisconnecting(false);
      getTailScaleStatus();
    });
  },[getTailScaleStatus, send, setTailScaleConnectionState, setTailScaleIP, setTailScaleLoginUrl]);

  useEffect(() => {
    if (activeTab !== "tailscale") return;
    getTailScaleStatus();
    const timer = setInterval(() => {
      getTailScaleStatus(true);
    }, 3000);
    return () => {
      clearInterval(timer);
    };
  }, [activeTab, getTailScaleStatus]);

  if (!dataLoaded) {
    return (
      <div className="space-y-4">
        <SettingsPageHeader
          title={$at("Access")}
          description={$at("Manage the Access Control of the device")}
        />
        <div className="flex items-center justify-center py-12">
          <LoadingSpinner className="h-6 w-6" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <SettingsPageHeader
        title={$at("Access")}
        description={$at("Manage the Access Control of the device")}
      />

      {loaderData?.authMode && (
        <>
          <div className="space-y-4">
            <SettingsSectionHeader
              title={$at("Local")}
              description={$at("Manage the mode of local access to the device")}
            />
            <>
              <SettingsItem
                title={$at("HTTPS Mode")}
                description={$at("Configure secure HTTPS access to your device")}
              >
                <Select
                  className={isMobile ? "!w-full !h-[36px]" : "!w-[28%] !h-[36px]"}
                  value={tlsMode===""?"disabled":tlsMode}
                  onChange={e => handleTlsModeChange(e)}
                  options={[
                    { value: "disabled", label: "Disabled" },
                    { value: "self-signed", label: "Self-signed" },
                    { value: "custom", label: "Custom" },
                  ]}
                />
              </SettingsItem>

              {tlsMode === "custom" && (
                <div className="mt-4 space-y-4">
                  <div className="space-y-4">
                    <SettingsItem
                      title={$at("TLS Certificate")}
                      description={$at("Paste your TLS certificate below. For certificate chains, include the entire chain (leaf, intermediate, and root certificates).")}
                    />
                    <div className="space-y-4">
                      <TextAreaWithLabel
                        label={$at("Certificate")}
                        rows={3}
                        placeholder={
                          $at("-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----")
                        }
                        value={tlsCert}
                        onChange={e => handleTlsCertChange(e.target.value)}
                      />
                    </div>

                    <div className="space-y-4">
                      <div className="space-y-4">
                        <TextAreaWithLabel
                          label={$at("Private Key")}
                          description={$at("For security reasons, it will not be displayed after saving.")}
                          rows={3}
                          placeholder={
                            $at("-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----")
                          }
                          value={tlsKey}
                          onChange={e => handleTlsKeyChange(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-x-2">
                    <Button
                      size="SM"
                      theme="primary"
                      text={$at("Update TLS Settings")}
                      onClick={handleCustomTlsUpdate}
                    />
                  </div>
                </div>
              )}

              <SettingsItem
                title={$at("Authentication Mode")}
                description={`${$at("Current mode:")} ${loaderData.authMode === "password" ? $at("Password protected") : $at("No password")}`}
              >
                {loaderData.authMode === "password" ? (
                  <AntdButton
                    type="primary"
                    onClick={() => {
                      setModalView("deletePassword");
                      setOpenDialog(true);
                    }}
                    className={isMobile ? "w-full" : ""}
                  >{$at("Disable Protection")}</AntdButton>
                ) : (
                  <AntdButton
                    type="primary"
                    onClick={() => {
                      setModalView("createPassword");
                      setOpenDialog(true);  
                    }}
                    className={isMobile ? "w-full" : ""}
                  >{$at("Enable Password")}</AntdButton>
                )}
              </SettingsItem>
            </>

            {loaderData.authMode === "password" && (
              <SettingsItem
                title={$at("Change Password")}
                description={$at("Update your device access password")}
              >
                <AntdButton
                  type="primary"
                  onClick={() => {
                    setModalView("updatePassword");
                    setOpenDialog(true);
                  }}
                  className={isMobile ? "w-full" : ""}
                  >
                    {$at("Change Password")}
                  </AntdButton>
              </SettingsItem>
            )}

            <FirewallSettings />

          </div>
          <div className="h-px w-full bg-slate-800/10 dark:bg-slate-300/20" />
        </>
      )}

      <div className="space-y-4">
        <SettingsSectionHeader
          title={$at("WebRTC Servers")}
          description={$at("STUN and TURN servers used for peer connections")}
        />
        <GridCard>
          <AutoHeight>
            <div className="space-y-4 p-4">
              <WebRtcServersSettings />
            </div>
          </AutoHeight>
        </GridCard>
      </div>

      <div className="space-y-4">
        <SettingsSectionHeader
          title={$at("Remote")}
          description={$at("Manage the mode of Remote access to the device")}
        />

        {/* Tabs style from /home/cro/kvm_ui_251209/ui/src/second/components_setting/AccessContent/ */}
        <div className="overflow-x-auto pb-2">
          <div className="flex min-w-max">
            {[
              { id: "tailscale", label: "TailScale" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`
                  flex-1 min-w-[120px] px-6 py-3 text-sm font-medium transition-all duration-200 border-y border-r first:border-l first:rounded-l-lg last:rounded-r-lg flex items-center justify-center gap-2
                  ${
                    activeTab === tab.id
                      ? "!bg-[rgba(22,152,217,1)] dark:!bg-[rgba(45,106,229,1))] !text-white border-[rgba(22,152,217,1)] dark:border-[rgba(45,106,229,1)]"
                      : "bg-transparent text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-[rgba(22,152,217,1)] dark:hover:border-[rgba(45,106,229,1)] hover:text-[rgba(22,152,217,1)] dark:hover:text-[rgba(45,106,229,1)]"
                  }
                `}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          {activeVpnAutoStartStatus?.status === "failed" && (
            <div className="mb-4 rounded-md border border-red-300/60 bg-red-50/80 p-3 dark:border-red-700/60 dark:bg-red-950/20">
              <div className="text-sm font-medium text-red-700 dark:text-red-300">
                Auto start failed
              </div>
              <div className="mt-1 text-xs text-red-600 dark:text-red-400">
                {`Tool: ${activeVpnAutoStartStatus.tool} | Attempts: ${activeVpnAutoStartStatus.attempts} | Retries: ${activeVpnAutoStartStatus.maxRetries}`}
              </div>
              {activeVpnAutoStartStatus.lastError && (
                <pre className="mt-2 whitespace-pre-wrap break-all text-xs text-red-700 dark:text-red-300">
                  {activeVpnAutoStartStatus.lastError}
                </pre>
              )}
            </div>
          )}

          {activeTab === "tailscale" && (
                <AutoHeight>
                  <GridCard>
                    <div className="p-4">
                      <div className="space-y-4">
                        {/* Experimental Badge */}
                        <div>
                          <span className="inline-flex items-center rounded border border-red-500 px-2 py-0.5 text-xs font-medium text-red-600 dark:text-red-400">
                            Experimental
                          </span>
                        </div>

                        {tailScaleBusy && (
                          <div className="flex items-center text-[rgba(22,152,217,1)] dark:text-[rgba(45,106,229,1)]">
                            <LoadingSpinner className="h-4 w-4" />
                          </div>
                        )}

                        <div className={tailScaleBusy ? "pointer-events-none opacity-50" : ""}>
                          {tailScaleConnectionState === "connecting" && (
                            <div className="flex items-center justify-between gap-x-2">
                              <p>Connecting...</p>
                              <Button
                                size="SM"
                                theme="light"
                                text={$at("Cancel")}
                                onClick={handleTailScaleCancel}
                                disabled={isDisconnecting}
                              />
                            </div>
                          )}

                          {tailScaleConnectionState === "connected" && (
                            <div className="space-y-4">
                              <div className="flex items-center gap-x-2 justify-between">
                                {tailScaleLoginUrl && (
                                  <p>{$at("Login URL:")} <a href={tailScaleLoginUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400">LoginUrl</a></p>
                                )}
                                {!tailScaleLoginUrl && (
                                  <p>{$at("Wait to obtain the Login URL")}</p>
                                )}
                                <Button
                                  size="SM"
                                  theme="danger"
                                  text={isDisconnecting ? $at("Quitting...") : $at("Quit")}
                                  onClick={handleTailScaleLogout}
                                  disabled={isDisconnecting === true || tailScaleActionLoading}
                                />
                              </div>
                            </div>
                          )}

                          {tailScaleConnectionState === "logined" && (
                            <div className="space-y-4">
                              {/* IP and Quit button on the same line */}
                              <div className="flex items-center justify-between">
                                <span className="text-sm text-slate-700 dark:text-slate-300">
                                  IP: {tailScaleIP}
                                </span>
                                <Button
                                  size="SM"
                                  theme="danger"
                                  text={isDisconnecting ? $at("Quitting...") : $at("Quit")}
                                  onClick={handleTailScaleLogout}
                                  disabled={isDisconnecting === true || tailScaleActionLoading}
                                />
                              </div>
                            </div>
                          )}

                          {tailScaleConnectionState === "closed" && (
                            <div className="text-sm text-red-600 dark:text-red-400">
                              <p>Connect fail, please retry</p>
                            </div>
                          )}

                          {((tailScaleConnectionState === "disconnected") || (tailScaleConnectionState === "closed")) && (
                            <InputFieldWithLabel
                              size="SM"
                              type="password"
                              label={$at("Auth key (optional)")}
                              placeholder="tskey-auth-..."
                              autoComplete="off"
                              value={tsAuthKey}
                              onChange={e => setTsAuthKey(e.target.value)}
                            />
                          )}

                          {((tailScaleConnectionState === "disconnected") || (tailScaleConnectionState === "closed")) && (
                            <Button
                              size="SM"
                              theme="primary"
                              text={$at("Enable")}
                              onClick={handleTailScaleLogin}
                              disabled={tailScaleBusy}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  </GridCard>
                </AutoHeight>
          )}

		</div>

      
        



      



    </div>
    </div>
  );
}

SettingsAccessIndex.loader = loader;
