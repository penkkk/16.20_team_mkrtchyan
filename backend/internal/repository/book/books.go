package book

import (
	"context"
	"errors"

	"opd/internal/db"

	"github.com/jackc/pgx/v5"
)

type CreateInput struct {
	Title        string
	Author       string
	Description  string
	AccessLevel  string
	Level        string
	Topic        string
	BookKey      string
	BookFilename string
	CoverKey     string
}

func (r *PostgresRepository) Create(ctx context.Context, input CreateInput) (string, error) {
	return r.queries.CreateBook(ctx, db.CreateBookParams{
		Title: input.Title, Author: input.Author, Description: input.Description,
		AccessLevel: input.AccessLevel, Level: input.Level, Topic: input.Topic,
		BookKey: input.BookKey, CoverKey: input.CoverKey, BookFilename: input.BookFilename,
	})
}

type ListInput struct {
	Search          string
	Topic           string
	Limit           int
	Offset          int
	TitleAuthorOnly bool
}

type Book struct {
	ID          string
	Title       string
	Author      string
	Description string
	AccessLevel string
	Level       string
	Topic       string
}

func (r *PostgresRepository) List(ctx context.Context, input ListInput) ([]Book, error) {
	rows, err := r.queries.ListBooks(ctx, db.ListBooksParams{
		Search: input.Search, Topic: input.Topic, PageLimit: int64(input.Limit), PageOffset: int64(input.Offset),
		TitleAuthorOnly: input.TitleAuthorOnly,
	})
	if err != nil {
		return nil, err
	}
	books := make([]Book, 0, len(rows))
	for _, row := range rows {
		books = append(books, Book{ID: row.ID, Title: row.Title, Author: row.Author, Description: row.Description, AccessLevel: row.AccessLevel, Level: row.Level, Topic: row.Topic})
	}
	return books, nil
}

var ErrNotFound = errors.New("book not found")

type StoredBook struct {
	AccessLevel  string
	Title        string
	BookKey      string
	CoverKey     string
	BookFilename string
}

func (r *PostgresRepository) GetForReader(ctx context.Context, id, userID string) (StoredBook, bool, error) {
	row, err := r.queries.GetBookForReader(ctx, db.GetBookForReaderParams{BookID: id, UserID: userID})
	if errors.Is(err, pgx.ErrNoRows) {
		return StoredBook{}, false, ErrNotFound
	}
	if err != nil {
		return StoredBook{}, false, err
	}
	return StoredBook{
		Title:        row.Title,
		BookKey:      row.BookKey,
		CoverKey:     row.CoverKey,
		BookFilename: row.BookFilename,
	}, row.Allowed, nil
}

func (r *PostgresRepository) RecordOpen(ctx context.Context, id, userID string) error {
	return r.queries.RecordReaderOpen(ctx, db.RecordReaderOpenParams{BookID: id, UserID: userID})
}

func (r *PostgresRepository) Get(ctx context.Context, id string) (StoredBook, error) {
	row, err := r.queries.GetBook(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return StoredBook{}, ErrNotFound
	}
	if err != nil {
		return StoredBook{}, err
	}
	return StoredBook{Title: row.Title, BookKey: row.BookKey, CoverKey: row.CoverKey, BookFilename: row.BookFilename, AccessLevel: row.AccessLevel}, nil
}

func (r *PostgresRepository) Delete(ctx context.Context, id string) error {
	affected, err := r.queries.DeleteBook(ctx, id)
	if err != nil {
		return err
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}
