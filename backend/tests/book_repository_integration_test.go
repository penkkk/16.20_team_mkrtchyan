//go:build integration

package tests

import (
	"context"
	"errors"
	"testing"

	bookrepo "opd/internal/repository/book"
)

func testBookRepository(t *testing.T, repo *bookrepo.PostgresRepository) {
	t.Helper()
	ctx := context.Background()
	ids := make([]string, 0, 3)
	defer func() {
		for _, id := range ids {
			if err := repo.Delete(ctx, id); err != nil && !errors.Is(err, bookrepo.ErrNotFound) {
				t.Errorf("cleanup book: %v", err)
			}
		}
	}()
	for _, book := range []bookrepo.CreateInput{
		{Title: "SQLC Alpha", Author: "Ada", Description: "first", AccessLevel: "free", Level: "beginner", Topic: "Golang", BookKey: "sqlc-book-a", CoverKey: "sqlc-cover-a", BookFilename: "alpha.pdf"},
		{Title: "SQLC Beta", Author: "Boris", Description: "second", AccessLevel: "subscription", Level: "advanced", Topic: "Golang", BookKey: "sqlc-book-b", CoverKey: "sqlc-cover-b", BookFilename: "beta.epub"},
		{Title: "SQLC Gamma", Author: "Ada", Description: "third", AccessLevel: "free", Level: "intermediate", Topic: "Rust", BookKey: "sqlc-book-c", CoverKey: "sqlc-cover-c", BookFilename: "gamma.pdf"},
	} {
		id, err := repo.Create(ctx, book)
		if err != nil {
			t.Fatalf("create book: %v", err)
		}
		ids = append(ids, id)
	}
	book, err := repo.Get(ctx, ids[1])
	if err != nil || book.Title != "SQLC Beta" || book.BookKey != "sqlc-book-b" || book.CoverKey != "sqlc-cover-b" || book.BookFilename != "beta.epub" || book.AccessLevel != "subscription" {
		t.Fatalf("get book: %+v, %v", book, err)
	}
	rows, err := repo.List(ctx, bookrepo.ListInput{Search: "sqlc", Topic: "GOLANG", Limit: 1})
	if err != nil || len(rows) != 1 {
		t.Fatalf("first page: %+v, %v", rows, err)
	}
	next, err := repo.List(ctx, bookrepo.ListInput{Search: "sqlc", Topic: "GOLANG", Limit: 1, Offset: 1})
	if err != nil || len(next) != 1 || next[0].ID == rows[0].ID {
		t.Fatalf("second page: %+v, %v", next, err)
	}
	matches, err := repo.List(ctx, bookrepo.ListInput{Search: "ada", Topic: "rust", Limit: 10})
	if err != nil || len(matches) != 1 || matches[0].ID != ids[2] {
		t.Fatalf("filtered books: %+v, %v", matches, err)
	}
	for _, query := range []struct {
		term string
		want int
	}{{"sqlc", 3}, {"aDa", 2}, {"golang", 0}} {
		matches, err := repo.List(ctx, bookrepo.ListInput{Search: query.term, Limit: 10, TitleAuthorOnly: true})
		if err != nil || len(matches) != query.want {
			t.Fatalf("title and author search for %q: %+v, %v", query.term, matches, err)
		}
	}
	if err := repo.Delete(ctx, ids[0]); err != nil {
		t.Fatalf("delete book: %v", err)
	}
	if _, err := repo.Get(ctx, ids[0]); !errors.Is(err, bookrepo.ErrNotFound) {
		t.Fatalf("get deleted: %v", err)
	}
	if err := repo.Delete(ctx, ids[0]); !errors.Is(err, bookrepo.ErrNotFound) {
		t.Fatalf("delete absent: %v", err)
	}
}
