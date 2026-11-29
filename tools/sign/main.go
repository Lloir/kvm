// Command sign: ed25519 release signing for PicoKVM updates, in the format ota.go verifies
// (hex public key via -ldflags builtOtaPublicKey; raw 64-byte signature of sha256(file)).
//
//	go run ./tools/sign keygen release.key   # prints the HEX public key for OTA_PUBLIC_KEY
//	go run ./tools/sign sign release.key FILE  # writes FILE.sig
//	go run ./tools/sign verify PUBHEX FILE     # checks FILE.sig against the public key (exit 1 if not)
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

func verifyFile(pub ed25519.PublicKey, path string, sig []byte) (bool, error) {
	f, err := os.Open(path)
	if err != nil {
		return false, err
	}
	defer f.Close()
	h := sha256.New()
	if _, err := io.Copy(h, f); err != nil {
		return false, err
	}
	return ed25519.Verify(pub, h.Sum(nil), sig), nil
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
	if os.Args[1] == "verify" {
		if len(os.Args) != 4 {
			die(fmt.Errorf("usage: sign verify PUBHEX FILE"))
		}
		pub, err := hex.DecodeString(strings.TrimSpace(os.Args[2]))
		if err != nil || len(pub) != ed25519.PublicKeySize {
			die(fmt.Errorf("bad public key (want %d bytes of hex)", ed25519.PublicKeySize))
		}
		sig, err := os.ReadFile(os.Args[3] + ".sig")
		if err != nil {
			die(err)
		}
		ok, err := verifyFile(ed25519.PublicKey(pub), os.Args[3], sig)
		if err != nil {
			die(err)
		}
		if !ok {
			die(fmt.Errorf("signature does NOT match the public key for %s", os.Args[3]))
		}
		fmt.Println("signature OK:", os.Args[3])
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
