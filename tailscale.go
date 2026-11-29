package kvm

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"strings"
	"time"
)

// Tailscale is controlled by talking to the stock tailscaled directly (started by
// /etc/init.d/S60tailscale). There is no third-party control server option: the
// device always uses Tailscale's own coordination server.

const tailscaleSocket = "/var/run/tailscale/tailscaled.sock"

type TailScaleSettings struct {
	State    string `json:"state"`
	LoginUrl string `json:"loginUrl"`
	IP       string `json:"ip"`
	Hostname string `json:"hostname"`
}

func tsCmd(ctx context.Context, args ...string) ([]byte, error) {
	full := append([]string{"--socket=" + tailscaleSocket}, args...)
	return exec.CommandContext(ctx, "tailscale", full...).CombinedOutput()
}

func rpcGetTailScaleSettings() (TailScaleSettings, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	out, err := tsCmd(ctx, "status", "--json")
	if err != nil && len(out) == 0 {
		return TailScaleSettings{State: "disconnected"}, nil
	}
	var st struct {
		BackendState string
		AuthURL      string
		Self         struct {
			HostName     string
			TailscaleIPs []string
		}
	}
	if jerr := json.Unmarshal(out, &st); jerr != nil {
		return TailScaleSettings{State: "disconnected"}, nil
	}
	// Map tailscaled's BackendState onto the states the UI understands.
	state := map[string]string{
		"Running": "logined", "NeedsLogin": "connected", "NeedsMachineAuth": "connected",
		"Starting": "connecting", "Stopped": "disconnected", "NoState": "disconnected",
	}[st.BackendState]
	if state == "" {
		state = "closed"
	}
	s := TailScaleSettings{State: state, LoginUrl: st.AuthURL, Hostname: st.Self.HostName}
	if len(st.Self.TailscaleIPs) > 0 {
		s.IP = st.Self.TailscaleIPs[0]
	}
	return s, nil
}

// rpcLoginTailScale joins the tailnet with an auth key, or (empty key) starts an
// interactive login whose URL appears in the settings state.
func rpcLoginTailScale(authKey string) (TailScaleSettings, error) {
	args := []string{"up", "--accept-dns=false", "--accept-routes=false", "--ssh", "--timeout=20s"}
	if k := strings.TrimSpace(authKey); k != "" {
		args = append(args, "--authkey="+k)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	go func() { _, _ = tsCmd(ctx, args...) }()
	for i := 0; i < 10; i++ {
		time.Sleep(2 * time.Second)
		s, _ := rpcGetTailScaleSettings()
		if s.State == "logined" {
			setLanProvisioning(false)
			return s, nil
		}
		if s.LoginUrl != "" {
			return s, nil
		}
	}
	return rpcGetTailScaleSettings()
}

// setLanProvisioning opens/closes the LAN web UI window and re-applies the firewall.
// Open while the device is not on the tailnet so a logout can never lock you out.
func setLanProvisioning(open bool) {
	const flag = "/userdata/picokvm/lan_ui"
	if open {
		_ = os.WriteFile(flag, []byte("1"), 0o644)
	} else {
		_ = os.Remove(flag)
	}
	_ = exec.Command("/etc/init.d/S35firewall", "restart").Run()
}

func rpcCancelTailScale() error {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if out, err := tsCmd(ctx, "down"); err != nil {
		return fmt.Errorf("tailscale down: %v: %s", err, out)
	}
	setLanProvisioning(true)
	return nil
}

func rpcLogoutTailScale() error {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if out, err := tsCmd(ctx, "logout"); err != nil {
		return fmt.Errorf("tailscale logout: %v: %s", err, out)
	}
	setLanProvisioning(true)
	return nil
}

// rpcGetVpnAutoStartStatus is kept so the UI's auto-start banner keeps working. Tailscale
// is started by /etc/init.d/S60tailscale at boot, so there is never a pending retry task.
func rpcGetVpnAutoStartStatus() map[string]struct{} {
	return map[string]struct{}{}
}
