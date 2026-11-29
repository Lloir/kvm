// Command sign: ed25519 release signing for PicoKVM updates, in the format ota.go verifies
// (hex public key via -ldflags builtOtaPublicKey; raw 64-byte signature of sha256(file)).
//
//	go run ./tools/sign keygen release.key   # prints the HEX public key for OTA_PUBLIC_KEY
//	go run ./tools/sign sign release.key FILE  # writes FILE.sig
package main

import (
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"os"
	"strings"
)

func die(e error) { fmt.Fprintln(os.Stderr, e); os.Exit(1) }

func signFile(priv ed25519.PrivateKey, path string) ([]byte, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	h := sha256.New()
	if _, err := io.Copy(h, f); err != nil {
		return nil, err
	}
	return ed25519.Sign(priv, h.Sum(nil)), nil
}

func main() {
	if len(os.Args) < 3 {
		die(fmt.Errorf("usage: sign keygen PRIV | sign PRIV FILE"))
	}
	if os.Args[1] == "keygen" {
		pub, priv, err := ed25519.GenerateKey(rand.Reader)
		if err != nil {
			die(err)
		}
		if err := os.WriteFile(os.Args[2], []byte(hex.EncodeToString(priv)), 0o600); err != nil {
			die(err)
		}
		fmt.Println(hex.EncodeToString(pub))
		return
	}
	if len(os.Args) != 4 || os.Args[1] != "sign" {
		die(fmt.Errorf("usage: sign sign PRIV FILE"))
	}
	kb, err := os.ReadFile(os.Args[2])
	if err != nil {
		die(err)
	}
	priv, err := hex.DecodeString(strings.TrimSpace(string(kb)))
	if err != nil || len(priv) != ed25519.PrivateKeySize {
		die(fmt.Errorf("bad private key"))
	}
	sig, err := signFile(ed25519.PrivateKey(priv), os.Args[3])
	if err != nil {
		die(err)
	}
	if err := os.WriteFile(os.Args[3]+".sig", sig, 0o644); err != nil {
		die(err)
	}
}
