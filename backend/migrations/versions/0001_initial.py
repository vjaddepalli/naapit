from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None

APP_TABLES = (
    "shops",
    "accounts",
    "tailoring_orders",
    "order_payments",
    "admin_audit",
)


def _adopt_existing_schema(connection) -> bool:
    inspector = sa.inspect(connection)
    if not inspector.has_table("naapit_schema_history", schema="public"):
        existing = [
            table
            for table in APP_TABLES
            if inspector.has_table(table, schema="public")
        ]
        if existing:
            raise RuntimeError(
                "NaapIt tables already exist without migration history; refusing to "
                "apply the initial Alembic migration over them."
            )
        return False

    versions = connection.execute(
        sa.text("SELECT version FROM public.naapit_schema_history")
    ).scalars().all()
    if versions != ["1"] or not all(
        inspector.has_table(table, schema="public") for table in APP_TABLES
    ):
        raise RuntimeError(
            "The existing NaapIt migration history is incomplete; refusing to adopt it."
        )

    op.drop_table("naapit_schema_history")
    return True


def upgrade() -> None:
    connection = op.get_bind()
    if _adopt_existing_schema(connection):
        return

    op.create_table(
        "shops",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False), primary_key=True),
        sa.Column("name", sa.String(length=100), nullable=False, server_default=""),
        sa.Column("language", sa.String(length=2), nullable=False, server_default="te"),
        sa.Column("setup_complete", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("status", sa.String(length=12), nullable=False, server_default="ACTIVE"),
        sa.Column("next_order_number", sa.BigInteger(), nullable=False, server_default="1"),
        sa.Column("version", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column(
            "created_at",
            postgresql.TIMESTAMP(precision=6),
            nullable=False,
            server_default=sa.text("(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')"),
        ),
        sa.CheckConstraint("language IN ('te', 'en')", name="ck_shops_language"),
        sa.CheckConstraint("status IN ('ACTIVE', 'SUSPENDED')", name="ck_shops_status"),
    )

    op.create_table(
        "accounts",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False), primary_key=True),
        sa.Column("email", sa.String(length=254), nullable=False),
        sa.Column("password_hash", sa.String(length=100), nullable=False),
        sa.Column("role", sa.String(length=10), nullable=False),
        sa.Column("shop_id", sa.BigInteger(), nullable=True),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column(
            "created_at",
            postgresql.TIMESTAMP(precision=6),
            nullable=False,
            server_default=sa.text("(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')"),
        ),
        sa.ForeignKeyConstraint(["shop_id"], ["shops.id"], name="fk_accounts_shop"),
        sa.UniqueConstraint("shop_id", name="uq_accounts_shop_id"),
        sa.CheckConstraint(
            "(role = 'OWNER' AND shop_id IS NOT NULL) OR "
            "(role = 'ADMIN' AND shop_id IS NULL)",
            name="ck_accounts_role_shop",
        ),
    )
    op.create_index(
        "accounts_email_case_insensitive",
        "accounts",
        [sa.text("LOWER(email)")],
        unique=True,
    )

    op.create_table(
        "tailoring_orders",
        sa.Column("draft_id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("customer", sa.String(length=100), nullable=False),
        sa.Column("garment", sa.String(length=50), nullable=False),
        sa.Column("bust", sa.Numeric(precision=4, scale=2), nullable=False),
        sa.Column("waist", sa.Numeric(precision=4, scale=2), nullable=False),
        sa.Column("shoulder", sa.Numeric(precision=4, scale=2), nullable=False),
        sa.Column("length", sa.Numeric(precision=4, scale=2), nullable=False),
        sa.Column("advance", sa.Numeric(precision=9, scale=2), nullable=False),
        sa.Column("delivery_date", sa.Date(), nullable=False),
        sa.Column(
            "order_number",
            sa.BigInteger(),
            sa.Identity(always=False),
            nullable=False,
            unique=True,
        ),
        sa.Column("phone", sa.String(length=25), nullable=False, server_default=""),
        sa.Column("notes", sa.String(length=2000), nullable=False, server_default=""),
        sa.Column("transcript", sa.Text(), nullable=True),
        sa.Column("quoted_price", sa.Numeric(precision=9, scale=2), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="RECEIVED"),
        sa.Column("version", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column(
            "updated_at",
            postgresql.TIMESTAMP(precision=6),
            nullable=False,
            server_default=sa.text("(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')"),
        ),
        sa.Column("shop_id", sa.BigInteger(), nullable=True),
        sa.Column("shop_order_number", sa.BigInteger(), nullable=True),
        sa.Column(
            "paid_total",
            sa.Numeric(precision=9, scale=2),
            nullable=False,
            server_default="0",
        ),
        sa.ForeignKeyConstraint(["shop_id"], ["shops.id"], name="fk_orders_shop"),
        sa.UniqueConstraint("shop_id", "draft_id", name="uq_orders_shop_draft"),
        sa.UniqueConstraint(
            "shop_id", "shop_order_number", name="uq_orders_shop_order_number"
        ),
        sa.CheckConstraint(
            "status IN ('RECEIVED', 'IN_PROGRESS', 'READY', 'DELIVERED', 'CANCELLED')",
            name="ck_orders_status",
        ),
        sa.CheckConstraint(
            "quoted_price IS NULL OR quoted_price >= advance",
            name="ck_orders_quote_at_least_advance",
        ),
        sa.CheckConstraint(
            "paid_total >= 0 AND (quoted_price IS NULL OR paid_total <= quoted_price)",
            name="ck_orders_paid_total",
        ),
    )
    op.create_index(
        "tailoring_orders_active_deliveries",
        "tailoring_orders",
        ["status", "delivery_date", "order_number"],
    )
    op.create_index(
        "tailoring_orders_shop_queue",
        "tailoring_orders",
        ["shop_id", "status", "delivery_date"],
    )

    op.create_table(
        "order_payments",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False), primary_key=True),
        sa.Column("shop_id", sa.BigInteger(), nullable=True),
        sa.Column("order_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("request_id", sa.String(length=80), nullable=False),
        sa.Column("amount", sa.Numeric(precision=9, scale=2), nullable=False),
        sa.Column("kind", sa.String(length=20), nullable=False),
        sa.Column("method", sa.String(length=10), nullable=False),
        sa.Column("note", sa.String(length=500), nullable=False, server_default=""),
        sa.Column("recorded_at", postgresql.TIMESTAMP(precision=6), nullable=True),
        sa.ForeignKeyConstraint(
            ["order_id"], ["tailoring_orders.draft_id"], name="fk_payments_order"
        ),
        sa.ForeignKeyConstraint(
            ["shop_id", "order_id"],
            ["tailoring_orders.shop_id", "tailoring_orders.draft_id"],
            name="fk_payments_shop_order",
        ),
        sa.UniqueConstraint("order_id", "request_id", name="uq_payments_retry"),
        sa.CheckConstraint("amount > 0", name="ck_payments_positive_amount"),
        sa.CheckConstraint(
            "kind IN ('ADVANCE', 'LEGACY_ADVANCE', 'PAYMENT')",
            name="ck_payments_kind",
        ),
        sa.CheckConstraint(
            "method IN ('CASH', 'UPI', 'OTHER', 'UNKNOWN')",
            name="ck_payments_method",
        ),
    )

    op.create_table(
        "admin_audit",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False), primary_key=True),
        sa.Column("actor_id", sa.BigInteger(), nullable=False),
        sa.Column("shop_id", sa.BigInteger(), nullable=False),
        sa.Column("action", sa.String(length=12), nullable=False),
        sa.Column("reason", sa.String(length=500), nullable=False),
        sa.Column(
            "created_at",
            postgresql.TIMESTAMP(precision=6),
            nullable=False,
            server_default=sa.text("(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')"),
        ),
        sa.ForeignKeyConstraint(["actor_id"], ["accounts.id"], name="fk_audit_actor"),
        sa.ForeignKeyConstraint(["shop_id"], ["shops.id"], name="fk_audit_shop"),
        sa.CheckConstraint(
            "action IN ('SUSPEND', 'REACTIVATE')",
            name="ck_admin_audit_action",
        ),
    )
    op.create_index("admin_audit_shop_history", "admin_audit", ["shop_id", "id"])


def downgrade() -> None:
    op.drop_index("admin_audit_shop_history", table_name="admin_audit")
    op.drop_table("admin_audit")
    op.drop_table("order_payments")
    op.drop_index("tailoring_orders_shop_queue", table_name="tailoring_orders")
    op.drop_index(
        "tailoring_orders_active_deliveries", table_name="tailoring_orders"
    )
    op.drop_table("tailoring_orders")
    op.drop_index("accounts_email_case_insensitive", table_name="accounts")
    op.drop_table("accounts")
    op.drop_table("shops")
