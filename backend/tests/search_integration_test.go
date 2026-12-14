//go:build integration

package tests

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"

	"opd/internal/embedding"
	embeddingv1 "opd/internal/gen/embedding/v1"
	bookhandler "opd/internal/handler/book"
	"opd/internal/handler/middleware"
	searchhandler "opd/internal/handler/search"
	authrepo "opd/internal/repository/auth"
	bookrepo "opd/internal/repository/book"
	searchrepo "opd/internal/repository/search"
	bookservice "opd/internal/service/book"
	searchservice "opd/internal/service/search"
	"opd/internal/service/token"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type searchFixture struct {
	pool    *pgxpool.Pool
	redis   *redis.Client
	manager *token.JWTManager
	books   []string
	users   []string
}

func newSearchFixture(t *testing.T) *searchFixture {
	t.Helper()
	if os.Getenv("OPD_TEST_DATABASE_URL") == "" || os.Getenv("OPD_TEST_REDIS_URL") == "" {
		t.Fatal("run tests/run-integration.sh")
	}
	pool, err := pgxpool.New(context.Background(), os.Getenv("OPD_TEST_DATABASE_URL"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	ensureIntegrationSchema(t, context.Background(), pool)
	options, err := redis.ParseURL(os.Getenv("OPD_TEST_REDIS_URL"))
	if err != nil {
		t.Fatal(err)
	}
	client := redis.NewClient(options)
	t.Cleanup(func() { _ = client.Close() })
	f := &searchFixture{pool: pool, redis: client, manager: token.NewJWTManager("search-integration-secret", "search-test", "search-test", time.Minute)}
	t.Cleanup(func() {
		for _, id := range f.books {
			if _, err := pool.Exec(context.Background(), "DELETE FROM reader_opens WHERE book_id=$1::uuid", id); err != nil {
				t.Error(err)
			}
			if _, err := pool.Exec(context.Background(), "DELETE FROM books WHERE id=$1::uuid", id); err != nil {
				t.Error(err)
			}
		}
		for _, id := range f.users {
			if _, err := pool.Exec(context.Background(), "DELETE FROM auth.users WHERE id=$1::uuid", id); err != nil {
				t.Error(err)
			}
		}
	})
	return f
}

func (f *searchFixture) user(t *testing.T, role string) string {
	t.Helper()
	var id string
	name := fmt.Sprintf("search_%d_%d", time.Now().UnixNano(), len(f.users))
	if err := f.pool.QueryRow(context.Background(), "INSERT INTO auth.users(username,email,role) VALUES($1,$2,$3) RETURNING id::text", name, name+"@example.test", role).Scan(&id); err != nil {
		t.Fatal(err)
	}
	f.users = append(f.users, id)
	return id
}

func (f *searchFixture) book(t *testing.T, access, topic string, texts []string, vector embedding.Vector, ready bool) string {
	t.Helper()
	var id string
	key := fmt.Sprintf("search-%d-%d", time.Now().UnixNano(), len(f.books))
	if err := f.pool.QueryRow(context.Background(), `INSERT INTO books(title,author,description,access_level,level,topic,book_key,cover_key)
	 VALUES('Search fixture','Author','Description',$1,'beginner',$2,$3,$3) RETURNING id::text`, access, topic, key).Scan(&id); err != nil {
		t.Fatal(err)
	}
	f.books = append(f.books, id)
	for i, text := range texts {
		if _, err := f.pool.Exec(context.Background(), "INSERT INTO book_pages(book_id,page_number,text) VALUES($1,$2,$3)", id, i+1, text); err != nil {
			t.Fatal(err)
		}
		encoded, err := json.Marshal(vector.Values)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := f.pool.Exec(context.Background(), `INSERT INTO book_chunks(book_id,page_number,chunk_index,text,embedding,model_version)
		 VALUES($1,$2,0,$3,$4::text::vector,$5)`, id, i+1, text, string(encoded), vector.ModelVersion); err != nil {
			t.Fatal(err)
		}
	}
	if ready {
		if _, err := f.pool.Exec(context.Background(), "UPDATE index_jobs SET state='indexed' WHERE book_id=$1", id); err != nil {
			t.Fatal(err)
		}
	}
	return id
}

type searchReaderStorage struct{}

func (searchReaderStorage) Put(context.Context, string, string, string, io.ReadSeeker, int64) error {
	return nil
}
func (searchReaderStorage) Delete(context.Context, string, string) error { return nil }
func (searchReaderStorage) Get(context.Context, string, string) (io.ReadCloser, string, int64, error) {
	const text = "%PDF-fixture"
	return io.NopCloser(strings.NewReader(text)), "application/pdf", int64(len(text)), nil
}

func (f *searchFixture) router(encoder searchservice.Embedder) *gin.Engine {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	v1 := router.Group("/api/v1")
	auth := middleware.AuthMiddleware(f.manager, f.redis)
	searchhandler.New(searchservice.New(searchrepo.NewPostgresRepository(f.pool), encoder, embedding.DefaultModelVersion)).RegisterRoutes(v1, middleware.OptionalAuth(f.manager, f.redis))
	books := bookrepo.NewPostgresRepository(f.pool)
	roles := authrepo.NewAuthPostgresRepository(f.pool)
	bookhandler.NewHandler(bookservice.NewBookService(books, searchReaderStorage{}, "books", "covers")).RegisterRoutes(v1, auth, middleware.RequireAdmin(roles))
	return router
}

func (f *searchFixture) request(t *testing.T, router http.Handler, path, userID string) (int, searchservice.Result) {
	t.Helper()
	request := httptest.NewRequest(http.MethodGet, path, nil)
	if userID != "" {
		signed, err := f.manager.IssueToken(userID, "search-test")
		if err != nil {
			t.Fatal(err)
		}
		request.Header.Set("Authorization", "Bearer "+signed)
	}
	w := httptest.NewRecorder()
	router.ServeHTTP(w, request)
	var response searchservice.Result
	if w.Code == 200 {
		if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil {
			t.Fatalf("decode search: %v body=%s", err, w.Body.String())
		}
	}
	return w.Code, response
}

func hasSearchBook(result searchservice.Result, id string) bool {
	for _, hit := range result.Results {
		if hit.BookID == id {
			return true
		}
	}
	return false
}

func TestContentSearchIntegration(t *testing.T) {
	f := newSearchFixture(t)
	reader, subscriber, admin := f.user(t, "user"), f.user(t, "user"), f.user(t, "admin")
	if _, err := f.pool.Exec(context.Background(), `INSERT INTO subscriptions(user_id,starts_at,expires_at) VALUES($1,now()-interval '1 day',now()+interval '1 day')`, subscriber); err != nil {
		t.Fatal(err)
	}
	lexical := f.book(t, "free", "Go", []string{strings.Repeat("filler ", 80) + "PostgreSQL indexes improve database queries", "PostgreSQL page two", "PostgreSQL page three", "PostgreSQL page four"}, testEmbeddingVector(1), true)
	semantic := f.book(t, "free", "Databases", []string{"An explanation of fast retrieval and database organization"}, testEmbeddingVector(0), true)
	paid := f.book(t, "subscription", "Databases", []string{"PostgreSQL paid confidential chapter"}, testEmbeddingVector(0), true)
	old := testEmbeddingVector(0)
	old.ModelVersion = "bge-m3@old"
	historical := f.book(t, "free", "Go", []string{"PostgreSQL historical material"}, old, true)
	pending := f.book(t, "free", "Go", []string{"PostgreSQL uncommitted index"}, testEmbeddingVector(0), false)
	if _, err := f.pool.Exec(context.Background(), `INSERT INTO book_chunks(book_id,page_number,chunk_index,text,embedding,model_version)
	 SELECT book_id,page_number,1,text,embedding,model_version FROM book_chunks WHERE book_id=$1 AND page_number=1`, lexical); err != nil {
		t.Fatal(err)
	}
	encoder := &searchEmbedderStub{vector: testEmbeddingVector(0)}
	router := f.router(encoder)
	path := "/api/v1/search?q=PostgreSQL"
	for _, tc := range []struct {
		name, user string
		paid       bool
	}{{"anonymous", "", false}, {"reader", reader, false}, {"subscriber", subscriber, true}, {"admin", admin, true}} {
		t.Run(tc.name, func(t *testing.T) {
			code, result := f.request(t, router, path, tc.user)
			if code != 200 || result.Mode != "hybrid" || result.Degraded || hasSearchBook(result, paid) != tc.paid || hasSearchBook(result, pending) || !hasSearchBook(result, lexical) || !hasSearchBook(result, semantic) {
				t.Fatalf("status=%d result=%+v", code, result)
			}
			seen := map[string]bool{}
			for i, hit := range result.Results {
				if seen[hit.BookID] || (i > 0 && hit.Score > result.Results[i-1].Score) {
					t.Fatal("duplicate books or unstable ranking")
				}
				seen[hit.BookID] = true
				if hit.BookID == lexical {
					if len(hit.Matches) != 3 {
						t.Fatalf("page grouping: %+v", hit.Matches)
					}
					pages := map[int]bool{}
					for _, m := range hit.Matches {
						if pages[m.PageNumber] || !strings.Contains(m.Snippet, "PostgreSQL") || strings.Contains(m.Snippet, "<b>") {
							t.Fatalf("invalid snippet: %+v", m)
						}
						pages[m.PageNumber] = true
					}
				}
			}
		})
	}
	t.Run("weighted RRF prioritizes lexical matches and pagination is stable", func(t *testing.T) {
		_, first := f.request(t, router, path+"&limit=1", "")
		_, next := f.request(t, router, path+"&limit=1&offset=1", "")
		if len(first.Results) != 1 || first.Results[0].BookID != lexical || !first.HasMore || len(next.Results) != 1 || next.Results[0].BookID == lexical {
			t.Fatalf("pagination first=%+v next=%+v", first, next)
		}
	})
	t.Run("vector version and source filters", func(t *testing.T) {
		_, result := f.request(t, router, "/api/v1/search?q=unmatchedword", "")
		if hasSearchBook(result, historical) || hasSearchBook(result, paid) || hasSearchBook(result, pending) || !hasSearchBook(result, semantic) {
			t.Fatalf("version/ACL filter: %+v", result)
		}
		_, result = f.request(t, router, path+"&topic=go&book_id="+lexical, "")
		if len(result.Results) != 1 || result.Results[0].BookID != lexical {
			t.Fatalf("book/topic filter: %+v", result)
		}
		_, result = f.request(t, router, path+"&book_id="+paid, "")
		if len(result.Results) != 0 {
			t.Fatal("private book ID bypassed ACL")
		}
	})
	t.Run("cancelled and expired subscriptions", func(t *testing.T) {
		if _, err := f.pool.Exec(context.Background(), "UPDATE subscriptions SET cancelled_at=now() WHERE user_id=$1", subscriber); err != nil {
			t.Fatal(err)
		}
		_, result := f.request(t, router, path, subscriber)
		if hasSearchBook(result, paid) {
			t.Fatal("cancelled subscription exposed content")
		}
		if _, err := f.pool.Exec(context.Background(), "UPDATE subscriptions SET cancelled_at=NULL,expires_at=now()-interval '1 second' WHERE user_id=$1", subscriber); err != nil {
			t.Fatal(err)
		}
		_, result = f.request(t, router, path, subscriber)
		if hasSearchBook(result, paid) {
			t.Fatal("expired subscription exposed content")
		}
	})
	t.Run("source URLs preserve read authorization", func(t *testing.T) {
		for _, user := range []string{reader, admin} {
			_, result := f.request(t, router, path, user)
			for _, hit := range result.Results {
				link := hit.Matches[0].FileURL
				request := httptest.NewRequest(http.MethodGet, strings.Split(link, "#")[0], nil)
				signed, err := f.manager.IssueToken(user, "search-test")
				if err != nil {
					t.Fatal(err)
				}
				request.Header.Set("Authorization", "Bearer "+signed)
				w := httptest.NewRecorder()
				router.ServeHTTP(w, request)
				if w.Code != 200 || w.Body.String() != "%PDF-fixture" {
					t.Fatalf("cannot read source %s: %d %s", link, w.Code, w.Body.String())
				}
			}
		}
	})
	t.Run("model errors fall back through the real gRPC transport", func(t *testing.T) {
		for _, kind := range []string{"busy", "offline", "deadline", "version", "malformed"} {
			t.Run(kind, func(t *testing.T) {
				target := startEmbeddingRPC(t, func(ctx context.Context, _ *embeddingv1.EncodeRequest) (*embeddingv1.EncodeResponse, error) {
					switch kind {
					case "busy":
						return nil, status.Error(codes.ResourceExhausted, "busy")
					case "offline":
						return nil, status.Error(codes.Unavailable, "offline")
					case "deadline":
						<-ctx.Done()
						return nil, status.FromContextError(ctx.Err()).Err()
					case "version":
						r := embeddingReply()
						r.ModelVersion = "wrong"
						return r, nil
					default:
						return &embeddingv1.EncodeResponse{}, nil
					}
				})
				client := newEmbeddingClient(t, embedding.Options{Target: target, Token: "fixture", Timeout: 80 * time.Millisecond})
				code, result := f.request(t, f.router(client), path, reader)
				if code != 200 || result.Mode != "fulltext" || !result.Degraded || !hasSearchBook(result, lexical) || hasSearchBook(result, semantic) || hasSearchBook(result, paid) {
					t.Fatalf("fallback status=%d result=%+v", code, result)
				}
			})
		}
	})
	t.Run("Russian morphology and empty results", func(t *testing.T) {
		russian := f.book(t, "free", "SQL", []string{"Индексы баз данных значительно ускоряют поиск"}, testEmbeddingVector(0), true)
		plain := f.router(nil)
		code, result := f.request(t, plain, "/api/v1/search?q="+url.QueryEscape("индексах"), "")
		if code != 200 || !hasSearchBook(result, russian) {
			t.Fatalf("Russian stemming: %+v", result)
		}
		code, result = f.request(t, plain, "/api/v1/search?q=unmatchedword", "")
		if code != 200 || len(result.Results) != 0 || result.Results == nil || result.HasMore {
			t.Fatalf("empty results: %+v", result)
		}
	})
	t.Run("revoked tokens cannot query private content", func(t *testing.T) {
		signed, err := f.manager.IssueToken(admin, "revoked")
		if err != nil {
			t.Fatal(err)
		}
		sum := sha256.Sum256([]byte(signed))
		key := "auth:blacklist:" + hex.EncodeToString(sum[:])
		if err := f.redis.Set(context.Background(), key, "1", time.Minute).Err(); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = f.redis.Del(context.Background(), key).Err() })
		request := httptest.NewRequest(http.MethodGet, path, nil)
		request.Header.Set("Authorization", "Bearer "+signed)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, request)
		if w.Code != 401 {
			t.Fatalf("revoked token accepted: %d", w.Code)
		}
	})
}

func TestContentSearchRelevanceIntegration(t *testing.T) {
	f := newSearchFixture(t)
	// The query points along axis 0; construct normalized vectors on either side
	// of the cutoff without relying on model-dependent semantic similarities.
	vectorAtDistance := func(distance float64) embedding.Vector {
		vector := testEmbeddingVector(0)
		similarity := 1 - distance
		vector.Values[0] = float32(similarity)
		vector.Values[1] = float32(math.Sqrt(1 - similarity*similarity))
		return vector
	}
	lexical := f.book(t, "free", "Relevance", []string{"Python programming"}, testEmbeddingVector(1), true)
	agreement := f.book(t, "free", "Relevance", []string{"Python programming"}, testEmbeddingVector(0), true)
	semantic := f.book(t, "free", "Relevance", []string{"A guide to scripting with indentation"}, vectorAtDistance(0.4499), true)
	kolobok := f.book(t, "free", "Relevance", []string{"Жили-были старик со старухой. Испекла старуха колобок."}, vectorAtDistance(0.4501), true)
	router := f.router(&searchEmbedderStub{vector: testEmbeddingVector(0)})
	path := "/api/v1/search?q=python&topic=Relevance"

	t.Run("python excludes the tale and preserves distant lexical matches", func(t *testing.T) {
		code, result := f.request(t, router, path, "")
		if code != 200 || result.Mode != "hybrid" || result.Degraded || result.HasMore || len(result.Results) != 3 || hasSearchBook(result, kolobok) {
			t.Fatalf("status=%d result=%+v", code, result)
		}
		for i, id := range []string{agreement, lexical, semantic} {
			if result.Results[i].BookID != id {
				t.Fatalf("unexpected ranking: %+v", result.Results)
			}
		}
	})
	t.Run("branch weights and distance cutoff", func(t *testing.T) {
		for _, tc := range []struct {
			name, id string
			weight   float64
		}{
			{"both branches", agreement, 1},
			{"lexical survives distance one", lexical, 0.7},
			{"semantic just below cutoff", semantic, 0.3},
			{"semantic just above cutoff", kolobok, 0},
		} {
			t.Run(tc.name, func(t *testing.T) {
				code, result := f.request(t, router, path+"&book_id="+tc.id, "")
				if code != 200 {
					t.Fatalf("status=%d", code)
				}
				if tc.weight == 0 {
					if len(result.Results) != 0 || result.Results == nil || result.HasMore {
						t.Fatalf("distant-only search must be empty: %+v", result)
					}
					return
				}
				if len(result.Results) != 1 || len(result.Results[0].Matches) != 1 {
					t.Fatalf("expected one book and match: %+v", result)
				}
				hit := result.Results[0]
				if math.Abs(hit.Score-tc.weight/61) > 1e-12 || math.Abs(hit.Matches[0].Score-hit.Score) > 1e-12 {
					t.Fatalf("unexpected weighted score: %+v", hit)
				}
			})
		}
	})
	t.Run("pagination counts only surviving books", func(t *testing.T) {
		code, first := f.request(t, router, path+"&limit=2", "")
		if code != 200 || len(first.Results) != 2 || !first.HasMore || first.Results[0].BookID != agreement || first.Results[1].BookID != lexical {
			t.Fatalf("first page: status=%d %+v", code, first)
		}
		code, next := f.request(t, router, path+"&limit=2&offset=2", "")
		if code != 200 || len(next.Results) != 1 || next.HasMore || next.Results[0].BookID != semantic {
			t.Fatalf("last page: status=%d %+v", code, next)
		}
		code, empty := f.request(t, router, path+"&limit=2&offset=3", "")
		if code != 200 || len(empty.Results) != 0 || empty.Results == nil || empty.HasMore {
			t.Fatalf("past last page: status=%d %+v", code, empty)
		}
	})
	t.Run("fulltext fallback preserves distant exact matches", func(t *testing.T) {
		code, result := f.request(t, f.router(nil), path+"&book_id="+lexical, "")
		if code != 200 || result.Mode != "fulltext" || !result.Degraded || len(result.Results) != 1 || result.Results[0].BookID != lexical {
			t.Fatalf("fallback: status=%d %+v", code, result)
		}
	})
}

func TestSearchWithRealBGE(t *testing.T) {
	target := os.Getenv("OPD_TEST_EMBEDDING_TARGET")
	if target == "" {
		t.Skip("set OPD_TEST_EMBEDDING_TARGET and OPD_TEST_EMBEDDING_TOKEN for the real BGE-M3 check")
	}
	f := newSearchFixture(t)
	client := newEmbeddingClient(t, embedding.Options{Target: target, Token: os.Getenv("OPD_TEST_EMBEDDING_TOKEN"), Timeout: 5 * time.Second})
	texts := []string{
		"PostgreSQL indexes speed up database queries. Vector search retrieves passages by semantic similarity instead of exact word matches.",
		"Python is a programming language. This chapter explains Python variables, functions, lists, and scripting.",
		"Жили-были старик со старухой. Испекла старуха колобок и положила на окно остудить. Колобок покатился по дорожке в лес и встретил зайца, волка, медведя и лису.",
	}
	ids := make([]string, len(texts))
	vectors := make([]embedding.Vector, len(texts))
	for i, text := range texts {
		vector, err := client.Encode(context.Background(), text)
		if err != nil {
			t.Fatal(err)
		}
		vectors[i] = vector
		ids[i] = f.book(t, "free", "BGE relevance", []string{text}, vector, true)
	}
	for _, tc := range []struct {
		query    string
		relevant int
	}{
		{"как искать фрагменты по смыслу", 0},
		{"How do I retrieve passages by their meaning?", 0},
		{"python", 1},
	} {
		t.Run(tc.query, func(t *testing.T) {
			// Reuse each real query embedding for search and threshold diagnostics.
			query, err := client.Encode(context.Background(), tc.query)
			if err != nil {
				t.Fatal(err)
			}
			distances := make([]float64, len(vectors))
			for i, vector := range vectors {
				var dot, queryNorm, norm float64
				for j, value := range vector.Values {
					x, y := float64(value), float64(query.Values[j])
					dot += x * y
					norm += x * x
					queryNorm += y * y
				}
				distances[i] = 1 - dot/math.Sqrt(norm*queryNorm)
			}
			for _, cutoff := range []float64{0.45, 0.50, 0.55, 0.60} {
				t.Logf("max_distance=%.2f relevant_dense_match=%t kolobok_dense_match=%t distances=%v",
					cutoff, distances[tc.relevant] <= cutoff, distances[2] <= cutoff, distances)
			}
			router := f.router(&searchEmbedderStub{vector: query})
			path := "/api/v1/search?topic=BGE+relevance&q=" + url.QueryEscape(tc.query)
			code, result := f.request(t, router, path, "")
			if code != 200 || result.Mode != "hybrid" || result.Degraded || !hasSearchBook(result, ids[tc.relevant]) || hasSearchBook(result, ids[2]) {
				t.Fatalf("real BGE response: status=%d %+v", code, result)
			}
			for _, hit := range result.Results {
				if len(hit.Matches) == 0 || hit.Matches[0].PageNumber != 1 {
					t.Fatalf("missing source page: %+v", hit)
				}
			}
		})
	}
}
