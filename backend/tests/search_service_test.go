package tests

import (
	"context"
	"errors"
	"strings"
	"testing"

	"opd/internal/embedding"
	searchrepo "opd/internal/repository/search"
	searchservice "opd/internal/service/search"

	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type searchRepoStub struct {
	input searchrepo.Params
	hits  []searchrepo.Hit
	err   error
	calls int
}

func (r *searchRepoStub) Search(_ context.Context, input searchrepo.Params) ([]searchrepo.Hit, error) {
	r.input, r.calls = input, r.calls+1
	return r.hits, r.err
}

type searchEmbedderStub struct {
	vector embedding.Vector
	err    error
	calls  int
}

func (e *searchEmbedderStub) Encode(context.Context, string) (embedding.Vector, error) {
	e.calls++
	return e.vector, e.err
}

func TestSearchServiceHybridPaginationAndSourceLinks(t *testing.T) {
	const id = "00000000-0000-0000-0000-000000000001"
	repo := &searchRepoStub{hits: []searchrepo.Hit{
		{BookID: id, Title: "Book", Matches: []searchrepo.Match{{PageNumber: 7, ChunkIndex: 2, Snippet: "A match"}}},
		{BookID: id, IsAdmin: true, Matches: []searchrepo.Match{{PageNumber: 8}}},
		{BookID: id},
	}}
	encoder := &searchEmbedderStub{vector: testEmbeddingVector(0)}
	service := searchservice.New(repo, encoder, embedding.DefaultModelVersion)
	response, err := service.Search(context.Background(), searchservice.Input{Query: "  поиск  ", Topic: " Go ", Limit: 2})
	if err != nil || response.Mode != "hybrid" || response.Degraded || !response.HasMore || len(response.Results) != 2 {
		t.Fatalf("response=%+v err=%v", response, err)
	}
	if repo.input.Query != "поиск" || repo.input.Topic != "Go" || repo.input.Limit != 3 || repo.input.Vector == nil || !strings.HasPrefix(*repo.input.Vector, "[1,0,0,") {
		t.Fatalf("input=%+v", repo.input)
	}
	match := response.Results[0].Matches[0]
	if match.ReaderURL != "/reader/"+id+"?page=7" || match.FileURL != "/api/v1/books/"+id+"/read#page=7" {
		t.Fatalf("source links=%+v", match)
	}
	if !strings.Contains(response.Results[1].Matches[0].FileURL, "/admin/books/") {
		t.Fatal("admin link must use the authorized admin endpoint")
	}
}

func TestSearchServiceFallbacks(t *testing.T) {
	for _, tc := range []struct {
		name, reason string
		encoder      *searchEmbedderStub
	}{
		{"disabled", "embedding_disabled", nil},
		{"busy", "embedding_busy", &searchEmbedderStub{err: status.Error(codes.ResourceExhausted, "busy")}},
		{"timeout", "embedding_timeout", &searchEmbedderStub{err: context.DeadlineExceeded}},
		{"unavailable", "embedding_unavailable", &searchEmbedderStub{err: status.Error(codes.Unavailable, "offline")}},
		{"bad payload", "embedding_invalid_response", &searchEmbedderStub{}},
		{"bad transport reply", "embedding_invalid_response", &searchEmbedderStub{err: embedding.ErrInvalidResponse}},
		{"old version", "model_version_mismatch", &searchEmbedderStub{vector: embedding.Vector{Values: testEmbeddingVector(0).Values, ModelVersion: "old"}}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			repo := &searchRepoStub{}
			var encoder searchservice.Embedder
			if tc.encoder != nil {
				encoder = tc.encoder
			}
			result, err := searchservice.New(repo, encoder, embedding.DefaultModelVersion).Search(context.Background(), searchservice.Input{Query: "query", Limit: 20})
			if err != nil || result.Mode != "fulltext" || !result.Degraded || result.FallbackReason != tc.reason || repo.input.Vector != nil || result.Results == nil {
				t.Fatalf("result=%+v err=%v", result, err)
			}
		})
	}
}

func TestSearchServiceValidationAndCancellation(t *testing.T) {
	for _, input := range []searchservice.Input{
		{Query: "", Limit: 20}, {Query: " ", Limit: 20}, {Query: strings.Repeat("я", 513), Limit: 20},
		{Query: "x\x00", Limit: 20}, {Query: "q", Limit: 51}, {Query: "q", Limit: 20, Offset: 101},
		{Query: "q", Limit: 20, BookID: "invalid"}, {Query: "q", Limit: 20, UserID: "invalid"},
	} {
		repo := &searchRepoStub{}
		_, err := searchservice.New(repo, nil, embedding.DefaultModelVersion).Search(context.Background(), input)
		if !errors.Is(err, searchservice.ErrInvalidInput) || repo.calls != 0 {
			t.Fatalf("accepted input=%+v err=%v", input, err)
		}
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	repo := &searchRepoStub{}
	_, err := searchservice.New(repo, nil, embedding.DefaultModelVersion).Search(ctx, searchservice.Input{Query: "q", Limit: 20})
	if !errors.Is(err, context.Canceled) || repo.calls != 0 {
		t.Fatal("cancelled request queried the DB")
	}
	if err := (searchservice.Input{Query: strings.Repeat("я", 512), Limit: 20}).Validate(); err != nil {
		t.Fatal("query limit must count Unicode characters")
	}
}
