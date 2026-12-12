// Package embedding provides the transport for the shared BGE-M3 contract.
package embedding

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"errors"
	"fmt"
	"math"
	"os"
	"strings"
	"time"

	embeddingv1 "opd/internal/gen/embedding/v1"

	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/credentials"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
)

const (
	Dimension           = 1024
	DefaultModelVersion = "bge-m3@5617a9f61b028005a4858fdac845db406aefb181"
)

var ErrInvalidResponse = errors.New("invalid embedding response")

type Vector struct {
	ModelVersion string
	Values       []float32
}

// Validate rejects malformed or zero vectors before PostgreSQL sees them.
func (v Vector) Validate() error {
	if len(v.Values) != Dimension || v.ModelVersion == "" {
		return ErrInvalidResponse
	}
	var squared float64
	for _, value := range v.Values {
		x := float64(value)
		if math.IsNaN(x) || math.IsInf(x, 0) {
			return ErrInvalidResponse
		}
		squared += x * x
	}
	if math.Abs(squared-1) > 0.01 {
		return ErrInvalidResponse
	}
	return nil
}

type Options struct {
	Target     string
	Token      string
	CAFile     string
	ServerName string
	Timeout    time.Duration
	TLS        bool
}

type Client struct {
	conn    *grpc.ClientConn
	stub    embeddingv1.EmbeddingServiceClient
	token   string
	timeout time.Duration
}

// New is lazy: an unavailable model must not prevent the HTTP API from starting.
// Empty Target disables semantic search and returns a nil client.
func New(options Options) (*Client, error) {
	if strings.TrimSpace(options.Target) == "" {
		return nil, nil
	}
	if strings.TrimSpace(options.Token) == "" || options.Timeout <= 0 {
		return nil, errors.New("embedding token and positive timeout are required")
	}
	transport, err := transportCredentials(options)
	if err != nil {
		return nil, err
	}
	conn, err := grpc.NewClient(options.Target,
		grpc.WithTransportCredentials(transport),
		grpc.WithDisableRetry(),
		grpc.WithDefaultCallOptions(grpc.MaxCallRecvMsgSize(128*1024)),
	)
	if err != nil {
		return nil, fmt.Errorf("create embedding connection: %w", err)
	}
	return &Client{conn: conn, stub: embeddingv1.NewEmbeddingServiceClient(conn), token: options.Token, timeout: options.Timeout}, nil
}

func transportCredentials(options Options) (credentials.TransportCredentials, error) {
	if !options.TLS {
		if options.CAFile != "" || options.ServerName != "" {
			return nil, errors.New("embedding TLS options require EMBEDDING_TLS_ENABLED=true")
		}
		return insecure.NewCredentials(), nil
	}
	config := &tls.Config{MinVersion: tls.VersionTLS12, ServerName: options.ServerName}
	if options.CAFile != "" {
		pem, err := os.ReadFile(options.CAFile)
		if err != nil {
			return nil, fmt.Errorf("read embedding CA: %w", err)
		}
		config.RootCAs = x509.NewCertPool()
		if !config.RootCAs.AppendCertsFromPEM(pem) {
			return nil, errors.New("embedding CA contains no certificates")
		}
	}
	return credentials.NewTLS(config), nil
}

func (c *Client) Close() error { return c.conn.Close() }

func (c *Client) Encode(ctx context.Context, text string) (Vector, error) {
	ctx, cancel := context.WithTimeout(ctx, c.timeout)
	defer cancel()
	ctx = metadata.AppendToOutgoingContext(ctx, "authorization", "Bearer "+c.token)
	var reply *embeddingv1.EncodeResponse
	var err error
	for attempt := 0; attempt < 2; attempt++ {
		reply, err = c.stub.Encode(ctx, &embeddingv1.EncodeRequest{Texts: []string{text}})
		if err == nil || !retryable(err) || attempt == 1 {
			break
		}
		timer := time.NewTimer(50 * time.Millisecond)
		select {
		case <-ctx.Done():
			timer.Stop()
			return Vector{}, ctx.Err()
		case <-timer.C:
		}
	}
	if err != nil {
		return Vector{}, err
	}
	if reply == nil || len(reply.Embeddings) != 1 || reply.Embeddings[0] == nil {
		return Vector{}, ErrInvalidResponse
	}
	vector := Vector{Values: reply.Embeddings[0].Values, ModelVersion: reply.ModelVersion}
	if err := vector.Validate(); err != nil {
		return Vector{}, err
	}
	return vector, nil
}

func retryable(err error) bool {
	code := status.Code(err)
	return code == codes.ResourceExhausted || code == codes.Unavailable
}
