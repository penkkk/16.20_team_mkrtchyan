package config

import (
	"errors"
	"os"
	"strconv"
	"strings"
	"time"

	"opd/internal/embedding"
)

type Config struct {
	SearchModelVersion      string
	S3AdminEndpoint         string
	S3AdminToken            string
	S3Endpoint              string
	S3Region                string
	S3AccessKey             string
	S3SecretKey             string
	S3BooksBucket           string
	S3CoversBucket          string
	HTTPPort                string
	AppPublicURL            string
	DataBaseURL             string
	JWTSecret               string
	JWTIssuer               string
	JWTAudience             string
	RedisURL                string
	Integration1CToken      string
	GoogleOAuthClientID     string
	YandexOAuthClientID     string
	YandexOAuthClientSecret string
	GoogleOAuthClientSecret string
	Embedding               embedding.Options
}

func Load() (Config, error) {
	httpPort := os.Getenv("APP_PORT")
	if httpPort == "" {
		httpPort = "8080"
	}
	if !strings.HasPrefix(httpPort, ":") {
		httpPort = ":" + httpPort
	}

	jwtSecret := strings.TrimSpace(os.Getenv("JWT_SECRET"))
	jwtIssuer := strings.TrimSpace(os.Getenv("JWT_ISSUER"))
	jwtAudience := strings.TrimSpace(os.Getenv("JWT_AUDIENCE"))

	err := JWTSecretsCheck(jwtSecret, jwtIssuer, jwtAudience)
	if err != nil {
		return Config{}, err
	}
	embeddingOptions, err := loadEmbedding()
	if err != nil {
		return Config{}, err
	}

	return Config{
		Embedding:               embeddingOptions,
		SearchModelVersion:      envDefault("SEARCH_MODEL_VERSION", embedding.DefaultModelVersion),
		S3AdminEndpoint:         envDefault("S3_ADMIN_ENDPOINT", "http://garage:3903"),
		S3AdminToken:            os.Getenv("GARAGE_ADMIN_TOKEN"),
		S3Endpoint:              envDefault("S3_ENDPOINT", "http://garage:3900"),
		S3Region:                envDefault("S3_REGION", "garage"),
		S3AccessKey:             os.Getenv("GARAGE_DEFAULT_ACCESS_KEY"),
		S3SecretKey:             os.Getenv("GARAGE_DEFAULT_SECRET_KEY"),
		S3BooksBucket:           envDefault("S3_BOOKS_BUCKET", "books"),
		S3CoversBucket:          envDefault("S3_COVERS_BUCKET", "covers"),
		HTTPPort:                httpPort,
		AppPublicURL:            strings.TrimRight(strings.TrimSpace(os.Getenv("APP_PUBLIC_URL")), "/"),
		DataBaseURL:             os.Getenv("DATABASE_URL"),
		RedisURL:                os.Getenv("REDIS_URL"),
		Integration1CToken:      strings.TrimSpace(os.Getenv("INTEGRATION_1C_TOKEN")),
		JWTSecret:               jwtSecret,
		JWTIssuer:               jwtIssuer,
		JWTAudience:             jwtAudience,
		GoogleOAuthClientID:     strings.TrimSpace(os.Getenv("GOOGLE_CLIENT_ID")),
		YandexOAuthClientID:     strings.TrimSpace(os.Getenv("YANDEX_CLIENT_ID")),
		GoogleOAuthClientSecret: strings.TrimSpace(os.Getenv("GOOGLE_CLIENT_SECRET")),
		YandexOAuthClientSecret: strings.TrimSpace(os.Getenv("YANDEX_CLIENT_SECRET")),
	}, nil
}

func loadEmbedding() (embedding.Options, error) {
	tlsEnabled, err := strconv.ParseBool(envDefault("EMBEDDING_TLS_ENABLED", "false"))
	if err != nil {
		return embedding.Options{}, errors.New("EMBEDDING_TLS_ENABLED must be a boolean")
	}
	timeout, err := time.ParseDuration(envDefault("EMBEDDING_TIMEOUT_SECONDS", "3") + "s")
	if err != nil || timeout <= 0 || timeout > 5*time.Second {
		return embedding.Options{}, errors.New("EMBEDDING_TIMEOUT_SECONDS must be greater than zero and at most 5")
	}
	return embedding.Options{
		Target:     strings.TrimSpace(os.Getenv("EMBEDDING_GRPC_TARGET")),
		Token:      strings.TrimSpace(os.Getenv("EMBEDDING_SERVICE_TOKEN")),
		TLS:        tlsEnabled,
		CAFile:     strings.TrimSpace(os.Getenv("EMBEDDING_TLS_CA")),
		ServerName: strings.TrimSpace(os.Getenv("EMBEDDING_TLS_SERVER_NAME")),
		Timeout:    timeout,
	}, nil
}

func JWTSecretsCheck(jwtSecret string, jwtIssuer string, jwtAudience string) error {
	if jwtSecret == "" {
		return errors.New("JWT_SECRET is required")
	}
	if jwtIssuer == "" {
		return errors.New("JWT_ISSUER is required")
	}
	if jwtAudience == "" {
		return errors.New("JWT_AUDIENCE is required")
	}

	return nil
}

func envDefault(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}
