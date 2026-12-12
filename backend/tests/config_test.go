package tests

import (
	"strings"
	"testing"
	"time"

	"opd/internal/config"
)

func TestJWTConfigurationRequiresAllValues(t *testing.T) {
	for _, tc := range []struct{ secret, issuer, audience, missing string }{
		{"", "issuer", "audience", "JWT_SECRET"},
		{"secret", "", "audience", "JWT_ISSUER"},
		{"secret", "issuer", "", "JWT_AUDIENCE"},
	} {
		if err := config.JWTSecretsCheck(tc.secret, tc.issuer, tc.audience); err == nil || !strings.Contains(err.Error(), tc.missing) {
			t.Fatalf("expected %s validation error, got %v", tc.missing, err)
		}
	}
	if err := config.JWTSecretsCheck("secret", "issuer", "audience"); err != nil {
		t.Fatal(err)
	}
}

func TestSearchConfiguration(t *testing.T) {
	t.Setenv("JWT_SECRET", "test-secret")
	t.Setenv("JWT_ISSUER", "test-issuer")
	t.Setenv("JWT_AUDIENCE", "test-audience")
	t.Setenv("EMBEDDING_GRPC_TARGET", " embedder:50051 ")
	t.Setenv("EMBEDDING_SERVICE_TOKEN", " test-token ")
	t.Setenv("EMBEDDING_TIMEOUT_SECONDS", "3")
	t.Setenv("EMBEDDING_TLS_ENABLED", "true")
	t.Setenv("EMBEDDING_TLS_CA", "/tls/ca.crt")
	t.Setenv("EMBEDDING_TLS_SERVER_NAME", "ml.example.test")
	t.Setenv("SEARCH_MODEL_VERSION", " bge-m3@fixture ")
	loaded, err := config.Load()
	if err != nil {
		t.Fatal(err)
	}
	if loaded.Embedding.Target != "embedder:50051" || loaded.Embedding.Token != "test-token" || !loaded.Embedding.TLS || loaded.Embedding.CAFile != "/tls/ca.crt" || loaded.Embedding.ServerName != "ml.example.test" || loaded.Embedding.Timeout != 3*time.Second || loaded.SearchModelVersion != "bge-m3@fixture" {
		t.Fatal("embedding configuration was not loaded")
	}
	for _, value := range []string{"bad", "0", "-1", "30"} {
		t.Setenv("EMBEDDING_TIMEOUT_SECONDS", value)
		if _, err := config.Load(); err == nil {
			t.Fatalf("accepted timeout %q", value)
		}
	}
	t.Setenv("EMBEDDING_TIMEOUT_SECONDS", "3")
	t.Setenv("EMBEDDING_TLS_ENABLED", "bad")
	if _, err := config.Load(); err == nil {
		t.Fatal("accepted invalid TLS flag")
	}
}

func TestLoadConfiguration(t *testing.T) {
	t.Setenv("APP_PORT", "")
	t.Setenv("JWT_SECRET", " secret ")
	t.Setenv("JWT_ISSUER", " issuer ")
	t.Setenv("JWT_AUDIENCE", " audience ")
	t.Setenv("APP_PUBLIC_URL", " https://app.example.com/ ")
	loaded, err := config.Load()
	if err != nil {
		t.Fatal(err)
	}
	if loaded.HTTPPort != ":8080" || loaded.JWTSecret != "secret" || loaded.JWTIssuer != "issuer" || loaded.JWTAudience != "audience" || loaded.AppPublicURL != "https://app.example.com" {
		t.Fatalf("unexpected defaults or normalization: %+v", loaded)
	}
	t.Setenv("APP_PORT", ":9090")
	loaded, err = config.Load()
	if err != nil || loaded.HTTPPort != ":9090" {
		t.Fatalf("explicit port was not preserved: %+v, err=%v", loaded, err)
	}
	t.Setenv("JWT_SECRET", "")
	if _, err := config.Load(); err == nil {
		t.Fatal("missing JWT secret was accepted")
	}
}
