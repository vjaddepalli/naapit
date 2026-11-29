from alembic import op
import sqlalchemy as sa

revision = "0002_require_shop_owned_orders"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def _replace_payment_kind_constraint(expression: str) -> None:
    connection = op.get_bind()
    for constraint in sa.inspect(connection).get_check_constraints("order_payments"):
        if "kind" in (constraint.get("sqltext") or "").lower():
            op.drop_constraint(
                constraint["name"], "order_payments", type_="check"
            )
    op.create_check_constraint(
        "ck_payments_kind", "order_payments", expression
    )


def upgrade() -> None:
    connection = op.get_bind()
    unassigned_orders = connection.execute(
        sa.text(
            """SELECT COUNT(*) FROM tailoring_orders
            WHERE shop_id IS NULL OR shop_order_number IS NULL"""
        )
    ).scalar_one()
    unassigned_payments = connection.execute(
        sa.text("SELECT COUNT(*) FROM order_payments WHERE shop_id IS NULL")
    ).scalar_one()
    legacy_advances = connection.execute(
        sa.text("SELECT COUNT(*) FROM order_payments WHERE kind='LEGACY_ADVANCE'")
    ).scalar_one()
    if unassigned_orders or unassigned_payments or legacy_advances:
        raise RuntimeError(
            "Cannot require shop ownership while unassigned orders or payments "
            "or legacy advances remain in the database."
        )

    op.alter_column(
        "tailoring_orders",
        "shop_id",
        existing_type=sa.BigInteger(),
        nullable=False,
    )
    op.alter_column(
        "tailoring_orders",
        "shop_order_number",
        existing_type=sa.BigInteger(),
        nullable=False,
    )
    op.alter_column(
        "order_payments",
        "shop_id",
        existing_type=sa.BigInteger(),
        nullable=False,
    )
    _replace_payment_kind_constraint("kind IN ('ADVANCE', 'PAYMENT')")


def downgrade() -> None:
    _replace_payment_kind_constraint(
        "kind IN ('ADVANCE', 'LEGACY_ADVANCE', 'PAYMENT')"
    )
    op.alter_column(
        "order_payments",
        "shop_id",
        existing_type=sa.BigInteger(),
        nullable=True,
    )
    op.alter_column(
        "tailoring_orders",
        "shop_order_number",
        existing_type=sa.BigInteger(),
        nullable=True,
    )
    op.alter_column(
        "tailoring_orders",
        "shop_id",
        existing_type=sa.BigInteger(),
        nullable=True,
    )
