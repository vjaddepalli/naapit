from datetime import date
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    SecretStr,
    StringConstraints,
    field_validator,
)


def to_camel(name: str) -> str:
    first, *rest = name.split("_")
    return first + "".join(part.capitalize() for part in rest)


class InputModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        extra="forbid",
    )


Customer = Annotated[str, StringConstraints(min_length=1, max_length=100)]
RequiredPhone = Annotated[
    str, StringConstraints(min_length=7, max_length=25, pattern=r"^[+0-9 ()-]+$")
]
Notes = Annotated[str | None, StringConstraints(max_length=2000)]
Money = Annotated[Decimal, Field(ge=0, max_digits=9, decimal_places=2)]
Measurement = Annotated[Decimal, Field(gt=0, max_digits=4, decimal_places=2)]


def validate_phone_number(value: str) -> str:
    digit_count = sum(character.isdigit() for character in value)
    if not 7 <= digit_count <= 15:
        raise ValueError("Enter a phone number containing 7 to 15 digits.")
    if value.count("+") > 1 or ("+" in value and not value.lstrip().startswith("+")):
        raise ValueError("A plus sign is only allowed at the start of the phone number.")
    return value.strip()


class ConfirmedDraft(InputModel):
    id: UUID
    customer: Customer
    garment: Annotated[str, StringConstraints(pattern=r"^(బ్లౌజ్|Blouse|blouse)$")]
    bust: Measurement
    waist: Measurement
    shoulder: Measurement
    length: Measurement
    advance: Money
    delivery_date: date
    confirmed: bool
    phone: RequiredPhone
    notes: Notes = None
    transcript: Annotated[str | None, StringConstraints(max_length=10000)] = None
    quoted_price: Money

    @field_validator("customer")
    @classmethod
    def customer_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Customer cannot be blank.")
        return value

    @field_validator("phone")
    @classmethod
    def valid_phone_number(cls, value: str) -> str:
        return validate_phone_number(value)

    @field_validator("delivery_date")
    @classmethod
    def supported_date(cls, value: date) -> date:
        if value.year < 1000:
            raise ValueError("Date is out of range.")
        return value


class EditOrder(InputModel):
    version: Annotated[int, Field(ge=0)]
    customer: Customer
    phone: RequiredPhone
    bust: Measurement
    waist: Measurement
    shoulder: Measurement
    length: Measurement
    notes: Notes = None
    quoted_price: Money
    delivery_date: date

    @field_validator("customer")
    @classmethod
    def customer_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Customer cannot be blank.")
        return value

    @field_validator("phone")
    @classmethod
    def valid_phone_number(cls, value: str) -> str:
        return validate_phone_number(value)

    @field_validator("delivery_date")
    @classmethod
    def supported_date(cls, value: date) -> date:
        if value.year < 1000:
            raise ValueError("Date is out of range.")
        return value


class StatusChange(InputModel):
    version: Annotated[int, Field(ge=0)]
    status: Annotated[str, StringConstraints(pattern=r"^(RECEIVED|IN_PROGRESS|READY|DELIVERED|CANCELLED)$")]


class PaymentDraft(InputModel):
    request_id: UUID
    amount: Annotated[Decimal, Field(gt=0, max_digits=9, decimal_places=2)]
    method: Annotated[str, StringConstraints(pattern=r"^(CASH|UPI|OTHER)$")]
    note: Annotated[str | None, StringConstraints(max_length=500)] = None


class ShopEdit(InputModel):
    name: Annotated[str, StringConstraints(min_length=1, max_length=100)]
    language: Annotated[str, StringConstraints(pattern=r"^(te|en)$")]
    version: Annotated[int, Field(ge=0)]

    @field_validator("name")
    @classmethod
    def name_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Shop name cannot be blank.")
        return value


class ShopStatusChange(InputModel):
    status: Annotated[str, StringConstraints(pattern=r"^(ACTIVE|SUSPENDED)$")]
    reason: Annotated[str, StringConstraints(min_length=1, max_length=500)]
    version: Annotated[int, Field(ge=0)]

    @field_validator("reason")
    @classmethod
    def reason_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Reason cannot be blank.")
        return value


class ShopOwnerCreate(InputModel):
    shop_name: Annotated[str, StringConstraints(min_length=1, max_length=100)]
    language: Annotated[str, StringConstraints(pattern=r"^(te|en)$")]
    owner_email: Annotated[
        str,
        StringConstraints(
            min_length=3,
            max_length=254,
            pattern=r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$",
        ),
    ]
    password: SecretStr

    @field_validator("shop_name")
    @classmethod
    def shop_name_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Shop name cannot be blank.")
        return value
