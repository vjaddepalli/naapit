from alembic import op
import sqlalchemy as sa

revision = "0003_seed_day_zero_admin"
down_revision = "0002_require_shop_owned_orders"
branch_labels = None
depends_on = None

ADMIN_EMAIL = "admin@example.test"
ADMIN_PASSWORD_HASH = "$2b$12$ZLp.kjV1iINGhZG3cAfdTeZtFDOYNuYaZEHzmGrz2bA8lAJW0R/im"


def upgrade() -> None:
    op.get_bind().execute(
        sa.text(
            """INSERT INTO accounts (email, password_hash, role, shop_id, enabled)
            VALUES (:email, :password_hash, 'ADMIN', NULL, TRUE)
            ON CONFLICT DO NOTHING"""
        ),
        {"email": ADMIN_EMAIL, "password_hash": ADMIN_PASSWORD_HASH},
    )


def downgrade() -> None:
    op.get_bind().execute(
        sa.text(
            """DELETE FROM accounts
            WHERE lower(email) = lower(:email)
              AND password_hash = :password_hash
              AND role = 'ADMIN'
              AND shop_id IS NULL"""
        ),
        {"email": ADMIN_EMAIL, "password_hash": ADMIN_PASSWORD_HASH},
    )
