package auth

import (
	"context"
	"errors"

	"opd/internal/db"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
)

const uniqueViolationCode = "23505"

func (r *AuthPostgresRepository) CreateUser(ctx context.Context, input CreateUserInput) (User, error) {
	user, err := r.queries.CreateUser(ctx, db.CreateUserParams{
		Username:   input.Username,
		Email:      input.Email,
		TgUsername: textFromStringPtr(input.TgUsername),
		Name:       textFromString(input.Name),
		Surname:    textFromString(input.Surname),
	})
	if err != nil {
		if fields := userUniqueConstraintFields(err); len(fields) > 0 {
			return User{}, NewUniqueConstraintError(fields...)
		}

		return User{}, err
	}

	return userFromDB(user), nil
}

func (r *AuthPostgresRepository) CreateUserPassword(ctx context.Context, input CreateUserPasswordInput) (UserPassword, error) {
	userID, err := uuidFromString(input.UserID)
	if err != nil {
		return UserPassword{}, err
	}

	password, err := r.queries.CreateUserPassword(ctx, db.CreateUserPasswordParams{
		UserID:       userID,
		PasswordHash: input.PasswordHash,
	})
	if err != nil {
		if fields := userPasswordUniqueConstraintFields(err); len(fields) > 0 {
			return UserPassword{}, NewUniqueConstraintError(fields...)
		}

		return UserPassword{}, err
	}

	return userPasswordFromDB(password), nil
}

func (r *AuthPostgresRepository) GetUserCredentialsByLogin(ctx context.Context, login string) (UserCredentials, error) {
	credentials, err := r.queries.GetUserCredentialsByLogin(ctx, login)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return UserCredentials{}, ErrNotFound
		}

		return UserCredentials{}, err
	}

	return userCredentialsFromDB(credentials), nil
}

func (r *AuthPostgresRepository) GetUserByID(ctx context.Context, input GetUserByIDInput) (User, error) {
	userID, err := uuidFromString(input.UserID)
	if err != nil {
		return User{}, err
	}

	user, err := r.queries.GetUserByID(ctx, userID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return User{}, ErrNotFound
		}

		return User{}, err
	}

	return userFromDB(user), nil
}

func (r *AuthPostgresRepository) FindUserConflicts(ctx context.Context, input FindUserConflictsInput) ([]string, error) {
	return r.queries.FindUserConflicts(ctx, db.FindUserConflictsParams{
		Username:   input.Username,
		Email:      input.Email,
		TgUsername: textFromStringPtr(input.TgUsername),
	})
}

func (r *AuthPostgresRepository) GetUserPasswordByID(ctx context.Context, input GetPasswordByUserIDInput) error {
	userID, err := uuidFromString(input.UserID)
	if err != nil {
		return err
	}

	_, err = r.queries.GetUserPasswordByID(ctx, userID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNotFound
		}

		return err
	}
	return nil
}

func (r *AuthPostgresRepository) GetUserRoleByID(ctx context.Context, input GetRoleByUserID) (string, error) {
	userID, err := uuidFromString(input.UserID)
	if err != nil {
		return "", err
	}

	role, err := r.queries.GetUserRoleByID(ctx, userID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return "", ErrNotFound
		}

		return "", err
	}
	return role, nil
}

func userUniqueConstraintFields(err error) []string {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != uniqueViolationCode {
		return nil
	}

	switch pgErr.ConstraintName {
	case "users_username_key":
		return []string{"username"}
	case "users_email_key", "users_email_lower_uidx":
		return []string{"email"}
	case "users_tg_username_key":
		return []string{"tg_username"}
	default:
		return nil
	}
}

func userPasswordUniqueConstraintFields(err error) []string {
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != uniqueViolationCode {
		return nil
	}

	switch pgErr.ConstraintName {
	case "user_passwords_user_id_uidx":
		return []string{"user_id"}
	default:
		return nil
	}
}

func userFromDB(user db.AuthUser) User {
	return User{
		ID:         user.ID.String(),
		Username:   user.Username,
		Email:      user.Email,
		TgUsername: stringFromText(user.TgUsername),
		Name:       stringFromText(user.Name),
		Surname:    stringFromText(user.Surname),
		Role:       user.Role,
		CreatedAt:  user.CreatedAt.Time,
		UpdatedAt:  user.UpdatedAt.Time,
	}
}

func userCredentialsFromDB(credentials db.GetUserCredentialsByLoginRow) UserCredentials {
	return UserCredentials{
		User: User{
			ID:         credentials.ID.String(),
			Username:   credentials.Username,
			Email:      credentials.Email,
			TgUsername: stringFromText(credentials.TgUsername),
			Name:       stringFromText(credentials.Name),
			Surname:    stringFromText(credentials.Surname),
			Role:       credentials.Role,
			CreatedAt:  credentials.CreatedAt.Time,
			UpdatedAt:  credentials.UpdatedAt.Time,
		},
		PasswordHash: credentials.PasswordHash,
	}
}

func userPasswordFromDB(password db.AuthUserPassword) UserPassword {
	return UserPassword{
		ID:           password.ID.String(),
		UserID:       password.UserID.String(),
		PasswordHash: password.PasswordHash,
	}
}

func uuidFromString(value string) (pgtype.UUID, error) {
	var uuid pgtype.UUID
	if err := uuid.Scan(value); err != nil {
		return pgtype.UUID{}, err
	}

	return uuid, nil
}

func textFromStringPtr(value *string) pgtype.Text {
	if value == nil {
		return pgtype.Text{}
	}

	return textFromString(*value)
}

func textFromString(value string) pgtype.Text {
	return pgtype.Text{
		String: value,
		Valid:  true,
	}
}

func stringFromText(value pgtype.Text) string {
	if !value.Valid {
		return ""
	}

	return value.String
}
