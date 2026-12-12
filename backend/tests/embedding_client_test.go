package tests

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"encoding/pem"
	"errors"
	"math"
	"math/big"
	"net"
	"os"
	"path/filepath"
	"sync/atomic"
	"testing"
	"time"

	"opd/internal/embedding"
	embeddingv1 "opd/internal/gen/embedding/v1"

	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/credentials"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
)

type embeddingRPC struct {
	embeddingv1.UnimplementedEmbeddingServiceServer
	encode func(context.Context, *embeddingv1.EncodeRequest) (*embeddingv1.EncodeResponse, error)
}

func (s *embeddingRPC) Encode(ctx context.Context, req *embeddingv1.EncodeRequest) (*embeddingv1.EncodeResponse, error) {
	return s.encode(ctx, req)
}

func testEmbeddingVector(axis int) embedding.Vector {
	values := make([]float32, embedding.Dimension)
	values[axis] = 1
	return embedding.Vector{Values: values, ModelVersion: embedding.DefaultModelVersion}
}

func embeddingReply() *embeddingv1.EncodeResponse {
	v := testEmbeddingVector(0)
	return &embeddingv1.EncodeResponse{ModelVersion: v.ModelVersion, Embeddings: []*embeddingv1.Embedding{{Values: v.Values}}}
}

func startEmbeddingRPC(t *testing.T, fn func(context.Context, *embeddingv1.EncodeRequest) (*embeddingv1.EncodeResponse, error), options ...grpc.ServerOption) string {
	t.Helper()
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	server := grpc.NewServer(options...)
	embeddingv1.RegisterEmbeddingServiceServer(server, &embeddingRPC{encode: fn})
	go func() { _ = server.Serve(listener) }()
	t.Cleanup(server.Stop)
	return listener.Addr().String()
}

func newEmbeddingClient(t *testing.T, options embedding.Options) *embedding.Client {
	t.Helper()
	client, err := embedding.New(options)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = client.Close() })
	return client
}

func TestEmbeddingClientTransportAndRetry(t *testing.T) {
	var calls atomic.Int32
	target := startEmbeddingRPC(t, func(ctx context.Context, req *embeddingv1.EncodeRequest) (*embeddingv1.EncodeResponse, error) {
		md, _ := metadata.FromIncomingContext(ctx)
		if got := md.Get("authorization"); len(got) != 1 || got[0] != "Bearer fixture-token" {
			t.Error("missing service authorization")
		}
		if len(req.Texts) != 1 || req.Texts[0] != "запрос" {
			t.Error("invalid query request")
		}
		if calls.Add(1) == 1 {
			return nil, status.Error(codes.ResourceExhausted, "busy")
		}
		return embeddingReply(), nil
	})
	client := newEmbeddingClient(t, embedding.Options{Target: target, Token: "fixture-token", Timeout: time.Second})
	vector, err := client.Encode(context.Background(), "запрос")
	if err != nil || len(vector.Values) != 1024 || vector.ModelVersion != embedding.DefaultModelVersion || calls.Load() != 2 {
		t.Fatalf("result dimension=%d version=%s calls=%d err=%v", len(vector.Values), vector.ModelVersion, calls.Load(), err)
	}
}

func TestEmbeddingClientRetryIsBounded(t *testing.T) {
	var calls atomic.Int32
	target := startEmbeddingRPC(t, func(context.Context, *embeddingv1.EncodeRequest) (*embeddingv1.EncodeResponse, error) {
		calls.Add(1)
		return nil, status.Error(codes.ResourceExhausted, "busy")
	})
	client := newEmbeddingClient(t, embedding.Options{Target: target, Token: "fixture-token", Timeout: time.Second})
	_, err := client.Encode(context.Background(), "query")
	if status.Code(err) != codes.ResourceExhausted || calls.Load() != 2 {
		t.Fatalf("calls=%d err=%v", calls.Load(), err)
	}
}

func TestEmbeddingClientDeadlineAndInvalidReply(t *testing.T) {
	for _, kind := range []string{"deadline", "malformed"} {
		t.Run(kind, func(t *testing.T) {
			target := startEmbeddingRPC(t, func(ctx context.Context, _ *embeddingv1.EncodeRequest) (*embeddingv1.EncodeResponse, error) {
				if kind == "malformed" {
					return &embeddingv1.EncodeResponse{}, nil
				}
				<-ctx.Done()
				return nil, status.FromContextError(ctx.Err()).Err()
			})
			client := newEmbeddingClient(t, embedding.Options{Target: target, Token: "fixture-token", Timeout: 60 * time.Millisecond})
			started := time.Now()
			_, err := client.Encode(context.Background(), "query")
			if kind == "malformed" && !errors.Is(err, embedding.ErrInvalidResponse) {
				t.Fatalf("unexpected error: %v", err)
			}
			if kind == "deadline" && status.Code(err) != codes.DeadlineExceeded {
				t.Fatalf("unexpected error: %v", err)
			}
			if time.Since(started) > 2*time.Second {
				t.Fatal("embedding deadline was not respected")
			}
		})
	}
}

func TestEmbeddingVectorValidation(t *testing.T) {
	for _, kind := range []string{"size", "version", "zero", "nan", "inf", "normalization"} {
		v := testEmbeddingVector(0)
		switch kind {
		case "size":
			v.Values = v.Values[:1]
		case "version":
			v.ModelVersion = ""
		case "zero":
			v.Values[0] = 0
		case "nan":
			v.Values[0] = float32(math.NaN())
		case "inf":
			v.Values[0] = float32(math.Inf(1))
		case "normalization":
			v.Values[0] = 2
		}
		if !errors.Is(v.Validate(), embedding.ErrInvalidResponse) {
			t.Errorf("accepted %s", kind)
		}
	}
}

func TestEmbeddingTLSAndConfiguration(t *testing.T) {
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	template := &x509.Certificate{SerialNumber: big.NewInt(1), NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().Add(time.Hour), IsCA: true, BasicConstraintsValid: true, KeyUsage: x509.KeyUsageDigitalSignature | x509.KeyUsageCertSign, ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth}, IPAddresses: []net.IP{net.ParseIP("127.0.0.1")}}
	der, err := x509.CreateCertificate(rand.Reader, template, template, &key.PublicKey, key)
	if err != nil {
		t.Fatal(err)
	}
	keyDER, err := x509.MarshalECPrivateKey(key)
	if err != nil {
		t.Fatal(err)
	}
	certPEM := pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: der})
	cert, err := tls.X509KeyPair(certPEM, pem.EncodeToMemory(&pem.Block{Type: "EC PRIVATE KEY", Bytes: keyDER}))
	if err != nil {
		t.Fatal(err)
	}
	ca := filepath.Join(t.TempDir(), "ca.pem")
	if err := os.WriteFile(ca, certPEM, 0600); err != nil {
		t.Fatal(err)
	}
	target := startEmbeddingRPC(t, func(context.Context, *embeddingv1.EncodeRequest) (*embeddingv1.EncodeResponse, error) {
		return embeddingReply(), nil
	}, grpc.Creds(credentials.NewTLS(&tls.Config{MinVersion: tls.VersionTLS12, Certificates: []tls.Certificate{cert}})))
	client := newEmbeddingClient(t, embedding.Options{Target: target, Token: "fixture-token", TLS: true, CAFile: ca, Timeout: time.Second})
	if _, err := client.Encode(context.Background(), "query"); err != nil {
		t.Fatalf("TLS failed: %v", err)
	}
	wrong := newEmbeddingClient(t, embedding.Options{Target: target, Token: "fixture-token", TLS: true, CAFile: ca, ServerName: "wrong.example", Timeout: 60 * time.Millisecond})
	if _, err := wrong.Encode(context.Background(), "query"); err == nil {
		t.Fatal("accepted wrong certificate hostname")
	}
	if disabled, err := embedding.New(embedding.Options{}); disabled != nil || err != nil {
		t.Fatal("empty target must disable embeddings")
	}
	for _, options := range []embedding.Options{
		{Target: target, Timeout: time.Second},
		{Target: target, Token: "token"},
		{Target: target, Token: "token", Timeout: time.Second, CAFile: ca},
		{Target: target, Token: "token", Timeout: time.Second, TLS: true, CAFile: "missing.pem"},
	} {
		if client, err := embedding.New(options); err == nil {
			_ = client.Close()
			t.Fatal("accepted invalid embedding options")
		}
	}
}
