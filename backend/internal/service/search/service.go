package search

import (
	"context"
	"errors"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"opd/internal/embedding"
	searchrepo "opd/internal/repository/search"

	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

const (
	DefaultLimit  = 20
	MaxLimit      = 50
	MaxOffset     = 100
	MaxQueryRunes = 512
	ModeFulltext  = "fulltext"
	ModeHybrid    = "hybrid"
)

var (
	ErrInvalidInput = errors.New("invalid search input")
	uuidPattern     = regexp.MustCompile(`(?i)^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)
)

type Input struct {
	Query, UserID, BookID, Topic string
	Limit, Offset                int
}

func (in Input) Validate() error {
	if !utf8.ValidString(in.Query) || strings.ContainsRune(in.Query, 0) || strings.TrimSpace(in.Query) == "" || utf8.RuneCountInString(in.Query) > MaxQueryRunes {
		return ErrInvalidInput
	}
	if !utf8.ValidString(in.Topic) || strings.ContainsRune(in.Topic, 0) || utf8.RuneCountInString(in.Topic) > 128 || in.Limit < 1 || in.Limit > MaxLimit || in.Offset < 0 || in.Offset > MaxOffset {
		return ErrInvalidInput
	}
	for _, id := range []string{in.UserID, in.BookID} {
		if id != "" && !uuidPattern.MatchString(id) {
			return ErrInvalidInput
		}
	}
	return nil
}

type Match struct {
	Snippet    string  `json:"snippet"`
	ReaderURL  string  `json:"reader_url"`
	FileURL    string  `json:"file_url"`
	PageNumber int     `json:"page_number"`
	ChunkIndex int     `json:"chunk_index"`
	Score      float64 `json:"score"`
}

type Hit struct {
	BookID      string  `json:"book_id"`
	Title       string  `json:"title"`
	Author      string  `json:"author"`
	Topic       string  `json:"topic"`
	AccessLevel string  `json:"access_level"`
	Matches     []Match `json:"matches"`
	Score       float64 `json:"score"`
}

type Result struct {
	Query          string `json:"query"`
	Mode           string `json:"mode"`
	FallbackReason string `json:"fallback_reason,omitempty"`
	Results        []Hit  `json:"results"`
	Limit          int    `json:"limit"`
	Offset         int    `json:"offset"`
	Degraded       bool   `json:"degraded"`
	HasMore        bool   `json:"has_more"`
}

type Repository interface {
	Search(context.Context, searchrepo.Params) ([]searchrepo.Hit, error)
}
type Embedder interface {
	Encode(context.Context, string) (embedding.Vector, error)
}

type Service struct {
	repo         Repository
	embedder     Embedder
	modelVersion string
}

func New(repo Repository, embedder Embedder, modelVersion string) *Service {
	return &Service{repo: repo, embedder: embedder, modelVersion: modelVersion}
}

func (s *Service) Search(ctx context.Context, input Input) (Result, error) {
	input.Query = strings.TrimSpace(input.Query)
	input.Topic = strings.TrimSpace(input.Topic)
	if err := input.Validate(); err != nil {
		return Result{}, err
	}
	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	result := Result{Query: input.Query, Mode: ModeFulltext, Results: []Hit{}, Limit: input.Limit, Offset: input.Offset}
	params := searchrepo.Params{Query: input.Query, UserID: input.UserID, BookID: input.BookID, Topic: input.Topic, Limit: input.Limit + 1, Offset: input.Offset, ModelVersion: s.modelVersion}
	vector, reason := s.queryVector(ctx, input.Query)
	if ctx.Err() != nil {
		return Result{}, ctx.Err()
	}
	if reason != "" {
		result.Degraded, result.FallbackReason = true, reason
	} else {
		result.Mode, params.Vector = ModeHybrid, &vector
	}
	hits, err := s.repo.Search(ctx, params)
	if err != nil {
		return Result{}, err
	}
	result.HasMore = len(hits) > input.Limit
	if result.HasMore {
		hits = hits[:input.Limit]
	}
	for _, hit := range hits {
		item := Hit{BookID: hit.BookID, Title: hit.Title, Author: hit.Author, Topic: hit.Topic, AccessLevel: hit.AccessLevel, Score: hit.Score, Matches: []Match{}}
		file := "/api/v1/books/" + hit.BookID + "/read"
		if hit.IsAdmin {
			file = "/api/v1/admin/books/" + hit.BookID + "/download"
		}
		for _, match := range hit.Matches {
			page := strconv.Itoa(match.PageNumber)
			item.Matches = append(item.Matches, Match{
				PageNumber: match.PageNumber, ChunkIndex: match.ChunkIndex, Snippet: match.Snippet, Score: match.Score,
				ReaderURL: "/reader/" + hit.BookID + "?" + url.Values{"page": []string{page}}.Encode(),
				FileURL:   file + "#page=" + page,
			})
		}
		result.Results = append(result.Results, item)
	}
	return result, nil
}

func (s *Service) queryVector(ctx context.Context, text string) (string, string) {
	if s.embedder == nil {
		return "", "embedding_disabled"
	}
	vector, err := s.embedder.Encode(ctx, text)
	if err != nil {
		return "", fallbackReason(err)
	}
	if vector.Validate() != nil {
		return "", "embedding_invalid_response"
	}
	if vector.ModelVersion != s.modelVersion {
		return "", "model_version_mismatch"
	}
	var value strings.Builder
	value.WriteByte('[')
	for i, number := range vector.Values {
		if i > 0 {
			value.WriteByte(',')
		}
		value.WriteString(strconv.FormatFloat(float64(number), 'g', -1, 32))
	}
	value.WriteByte(']')
	return value.String(), ""
}

func fallbackReason(err error) string {
	switch {
	case errors.Is(err, embedding.ErrInvalidResponse):
		return "embedding_invalid_response"
	case errors.Is(err, context.DeadlineExceeded), status.Code(err) == codes.DeadlineExceeded:
		return "embedding_timeout"
	case status.Code(err) == codes.ResourceExhausted:
		return "embedding_busy"
	default:
		return "embedding_unavailable"
	}
}
