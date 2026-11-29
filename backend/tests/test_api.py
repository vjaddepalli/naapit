import unittest
from datetime import date
from decimal import Decimal
from unittest.mock import MagicMock, Mock, patch

from pydantic import ValidationError

from app.db import connect
from app.errors import ApiError
from app.main import app
from app.schemas import ConfirmedDraft, EditOrder, ShopOwnerCreate, to_camel
from app.services.admin_service import create_shop_owner
from app.services.account_service import validate_password
from app.services.order_service import STATUS_TRANSITIONS, validate_quote


class ApiContractTests(unittest.TestCase):
    def test_provision_password_accepts_short_nonempty_values(self):
        self.assertIsNone(validate_password("short"))
        self.assertIsNone(validate_password("é" * 36))
        with self.assertRaises(ValueError):
            validate_password("")
        with self.assertRaises(ValueError):
            validate_password("a" * 73)

    def test_status_graph_only_allows_forward_workflow_or_cancellation(self):
        self.assertIn("IN_PROGRESS", STATUS_TRANSITIONS["RECEIVED"])
        self.assertIn("CANCELLED", STATUS_TRANSITIONS["READY"])
        self.assertNotIn("DELIVERED", STATUS_TRANSITIONS["RECEIVED"])
        self.assertEqual(set(), STATUS_TRANSITIONS["DELIVERED"])
        self.assertEqual(set(), STATUS_TRANSITIONS["CANCELLED"])

    def test_quote_cannot_be_below_paid_total_or_clear_existing_quote(self):
        with self.assertRaises(ApiError):
            validate_quote(Decimal("499.99"), Decimal("500.00"))
        with self.assertRaises(ApiError):
            validate_quote(None, Decimal("500.00"), Decimal("1200.00"))
        validate_quote(Decimal("500.00"), Decimal("500.00"))

    def test_draft_schema_preserves_camel_case_contract_and_rejects_bad_values(self):
        draft = ConfirmedDraft.model_validate(
            {
                "id": "11111111-1111-4111-8111-111111111111",
                "customer": "  Fictional customer  ",
                "garment": "Blouse",
                "bust": "34.50",
                "waist": "28",
                "shoulder": "14",
                "length": "15",
                "phone": "+91 98765 43210",
                "advance": "500.00",
                "quotedPrice": "1200.00",
                "deliveryDate": "2030-05-18",
                "confirmed": True,
            }
        )
        self.assertEqual(date(2030, 5, 18), draft.delivery_date)
        self.assertEqual(Decimal("500.00"), draft.advance)
        self.assertEqual("deliveryDate", to_camel("delivery_date"))
        with self.assertRaises(ValidationError):
            ConfirmedDraft.model_validate(
                {
                    "id": "11111111-1111-4111-8111-111111111111",
                    "customer": "Fictional",
                    "garment": "Saree",
                    "bust": -1,
                    "waist": 28,
                    "shoulder": 14,
                    "length": 15,
                    "phone": "9876543210",
                    "advance": 0,
                    "quotedPrice": 1200,
                    "deliveryDate": "2030-05-18",
                    "confirmed": True,
                    "unknown": "rejected",
                }
            )
        with self.assertRaises(ValidationError):
            ConfirmedDraft.model_validate(
                {
                    "id": "11111111-1111-4111-8111-111111111111",
                    "customer": "Fictional",
                    "garment": "Blouse",
                    "bust": 34,
                    "waist": 28,
                    "shoulder": 14,
                    "length": 15,
                    "phone": "12-34-56",
                    "advance": 0,
                    "quotedPrice": 1200,
                    "deliveryDate": "2030-05-18",
                    "confirmed": True,
                }
            )
        required_fields = {
            "id": "11111111-1111-4111-8111-111111111111",
            "customer": "Fictional",
            "garment": "Blouse",
            "bust": 34,
            "waist": 28,
            "shoulder": 14,
            "length": 15,
            "phone": "9876543210",
            "advance": 0,
            "quotedPrice": 1200,
            "deliveryDate": "2030-05-18",
            "confirmed": True,
        }
        with self.assertRaises(ValidationError):
            ConfirmedDraft.model_validate(
                {key: value for key, value in required_fields.items() if key != "phone"}
            )
        with self.assertRaises(ValidationError):
            ConfirmedDraft.model_validate(
                {key: value for key, value in required_fields.items() if key != "quotedPrice"}
            )

    def test_admin_shop_owner_schema_accepts_expected_inputs(self):
        create = ShopOwnerCreate.model_validate(
            {
                "shopName": "Sample shop",
                "language": "en",
                "ownerEmail": "owner@example.test",
                "password": "short",
            }
        )
        self.assertEqual("owner@example.test", create.owner_email)
        self.assertEqual("short", create.password.get_secret_value())
        with self.assertRaises(ValidationError):
            ShopOwnerCreate.model_validate(
                {
                    "shopName": " ",
                    "language": "en",
                    "ownerEmail": "owner@example.test",
                    "password": "short",
                }
            )

    def test_order_edit_requires_phone_and_total_price(self):
        edit = {
            "version": 1,
            "customer": "Fictional customer",
            "phone": "+91 98765 43210",
            "bust": 34,
            "waist": 28,
            "shoulder": 14,
            "length": 15,
            "quotedPrice": 1200,
            "deliveryDate": "2030-05-18",
        }
        self.assertEqual("+91 98765 43210", EditOrder.model_validate(edit).phone)
        for field in ("phone", "quotedPrice"):
            with self.subTest(field=field), self.assertRaises(ValidationError):
                EditOrder.model_validate(
                    {key: value for key, value in edit.items() if key != field}
                )

    def test_admin_create_shop_owner_normalizes_email_and_stores_only_hash(self):
        request = ShopOwnerCreate.model_validate(
            {
                "shopName": "Sample shop",
                "language": "en",
                "ownerEmail": "Owner@Example.Test",
                "password": "short",
            }
        )
        connection = MagicMock()
        cursor = Mock()
        connection.cursor.return_value.__enter__.return_value = cursor
        cursor.fetchone.side_effect = [
            None,
            {
                "id": 17,
                "name": "Sample shop",
                "language": "en",
                "status": "ACTIVE",
                "version": 1,
                "created_at": None,
            },
        ]

        with patch(
            "app.services.admin_service.hash_password",
            return_value="bcrypt-hash",
        ) as hash_password:
            result = create_shop_owner(connection, request)

        hash_password.assert_called_once_with("short")
        self.assertEqual("owner@example.test", result["email"])
        self.assertNotIn("password", result)
        owner_insert = cursor.execute.call_args_list[2].args
        self.assertIn("INSERT INTO accounts", owner_insert[0])
        self.assertEqual(
            ("owner@example.test", "bcrypt-hash", 17),
            owner_insert[1],
        )

    def test_admin_create_shop_owner_rejects_duplicate_email_before_insert(self):
        request = ShopOwnerCreate.model_validate(
            {
                "shopName": "Sample shop",
                "language": "en",
                "ownerEmail": "owner@example.test",
                "password": "short",
            }
        )
        connection = MagicMock()
        cursor = Mock()
        connection.cursor.return_value.__enter__.return_value = cursor
        cursor.fetchone.return_value = {"id": 4}

        with patch(
            "app.services.admin_service.hash_password",
            return_value="bcrypt-hash",
        ):
            with self.assertRaises(ApiError) as raised:
                create_shop_owner(connection, request)

        self.assertEqual(409, raised.exception.status)
        self.assertEqual(1, cursor.execute.call_count)

    def test_openapi_exposes_existing_api_routes(self):
        paths = app.openapi()["paths"]
        expected_paths = {
            "/api/auth/csrf",
            "/api/auth/login",
            "/api/auth/logout",
            "/api/auth/me",
            "/api/shop",
            "/api/orders",
            "/api/orders/{draft_id}",
            "/api/orders/{draft_id}/status",
            "/api/orders/{draft_id}/payments",
            "/api/admin/overview",
            "/api/admin/shops",
            "/api/admin/shops/{shop_id}/status",
            "/api/admin/audit",
        }
        self.assertTrue(expected_paths.issubset(paths))
        self.assertIn("post", paths["/api/admin/shops"])
        query_names = {
            parameter["name"]
            for parameter in paths["/api/orders"]["get"]["parameters"]
        }
        self.assertIn("dueDate", query_names)

    def test_database_connection_uses_url_when_provided(self):
        with patch.dict(
            "os.environ",
            {
                "NAAPIT_DB_URL": "postgresql://naapit_user:test-password@db.example.test:5433/naapit_test?sslmode=require",
            },
            clear=True,
        ):
            with patch("app.db.psycopg.connect") as connect_mock:
                connect()
        args, kwargs = connect_mock.call_args
        self.assertEqual(
            "postgresql://naapit_user:test-password@db.example.test:5433/naapit_test?sslmode=require",
            args[0],
        )
        self.assertEqual("-c timezone=UTC", kwargs["options"])
        self.assertIn("row_factory", kwargs)

    def test_database_connection_accepts_sqlalchemy_psycopg_url(self):
        with patch.dict(
            "os.environ",
            {
                "NAAPIT_DB_URL": "postgresql+psycopg://naapit_user:test-password@db.example.test:5433/naapit_test",
            },
            clear=True,
        ):
            with patch("app.db.psycopg.connect") as connect_mock:
                connect()
        self.assertEqual(
            "postgresql://naapit_user:test-password@db.example.test:5433/naapit_test",
            connect_mock.call_args.args[0],
        )

    def test_database_connection_uses_individual_environment_values(self):
        with patch.dict(
            "os.environ",
            {
                "NAAPIT_DB_HOST": "db.example.test",
                "NAAPIT_DB_PORT": "5433",
                "NAAPIT_DB_NAME": "naapit_test",
                "NAAPIT_DB_USER": "naapit_user",
                "NAAPIT_DB_PASSWORD": "test-password",
                "NAAPIT_DB_SSLMODE": "require",
                "NAAPIT_DB_CONNECT_TIMEOUT": "15",
            },
            clear=True,
        ):
            with patch("app.db.psycopg.connect") as connect_mock:
                connect()
        args, kwargs = connect_mock.call_args
        self.assertEqual((), args)
        self.assertEqual(
            {
                "host": "db.example.test",
                "port": 5433,
                "dbname": "naapit_test",
                "user": "naapit_user",
                "password": "test-password",
                "sslmode": "require",
                "connect_timeout": 15,
            },
            {key: kwargs[key] for key in (
                "host", "port", "dbname", "user", "password", "sslmode", "connect_timeout"
            )},
        )


if __name__ == "__main__":
    unittest.main()
