package main

import (
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"os"
	"path/filepath"
	"testing"
)

// The signature must verify exactly the way ota.go does: ed25519.Verify(pub, sha256(file), sig)
// with a raw 64-byte signature.
func TestSignatureMatchesOtaFormat(t *testing.T) {
	pub, priv, _ := ed25519.GenerateKey(rand.Reader)
	p := filepath.Join(t.TempDir(), "fw")
	if err := os.WriteFile(p, []byte("firmware"), 0o644); err != nil {
		t.Fatal(err)
	}
	sig, err := signFile(priv, p)
	if err != nil {
		t.Fatal(err)
	}
	if len(sig) != ed25519.SignatureSize {
		t.Fatalf("signature is %d bytes, want %d", len(sig), ed25519.SignatureSize)
	}
	d := sha256.Sum256([]byte("firmware"))
	if !ed25519.Verify(pub, d[:], sig) {
		t.Fatal("signature does not verify the way ota.go checks it")
	}
	bad := sha256.Sum256([]byte("evil"))
	if ed25519.Verify(pub, bad[:], sig) {
		t.Fatal("tampered digest verified")
	}
}

func TestVerifyFile(t *testing.T) {
	pub, priv, _ := ed25519.GenerateKey(rand.Reader)
	p := filepath.Join(t.TempDir(), "fw")
	if err := os.WriteFile(p, []byte("firmware"), 0o644); err != nil {
		t.Fatal(err)
	}
	sig, _ := signFile(priv, p)
	if ok, err := verifyFile(pub, p, sig); err != nil || !ok {
		t.Fatalf("valid signature rejected: ok=%v err=%v", ok, err)
	}
	other, _, _ := ed25519.GenerateKey(rand.Reader)
	if ok, _ := verifyFile(other, p, sig); ok {
		t.Fatal("signature verified under a different public key")
	}
	if err := os.WriteFile(p, []byte("tampered"), 0o644); err != nil {
		t.Fatal(err)
	}
	if ok, _ := verifyFile(pub, p, sig); ok {
		t.Fatal("signature verified after the file changed")
	}
}
