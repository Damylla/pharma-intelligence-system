"""Pydantic v2 request and response validation schemas."""

from datetime import date, datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, Field, field_validator


class ProductCreate(BaseModel):
    category_id: int = Field(..., gt=0)
    manufacturer_id: int = Field(..., gt=0)
    barcode: str = Field(..., min_length=2, max_length=32)
    product_name: str = Field(..., min_length=2, max_length=200)
    selling_price: Decimal = Field(..., ge=0, max_digits=12, decimal_places=2)
    minimum_stock: int = Field(..., ge=0, le=100000)
    is_active: bool = True

    @field_validator("barcode", "product_name")
    @classmethod
    def not_blank(cls, v: str) -> str:
        s = v.strip()
        if not s:
            raise ValueError("Field cannot be blank")
        return s


class ProductUpdate(BaseModel):
    category_id: int = Field(..., gt=0)
    manufacturer_id: int = Field(..., gt=0)
    product_name: str = Field(..., min_length=2, max_length=200)
    selling_price: Decimal = Field(..., ge=0, max_digits=12, decimal_places=2)
    minimum_stock: int = Field(..., ge=0, le=100000)
    is_active: bool

    @field_validator("product_name")
    @classmethod
    def not_blank(cls, v: str) -> str:
        s = v.strip()
        if not s:
            raise ValueError("Product name cannot be blank")
        return s


class MasterEntityCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)

    @field_validator("name")
    @classmethod
    def not_blank(cls, v: str) -> str:
        s = v.strip()
        if not s:
            raise ValueError("Name cannot be blank")
        return s


class PurchaseItemInput(BaseModel):
    product_id: int = Field(..., gt=0)
    lot_number: str = Field(..., min_length=2, max_length=80)
    expiry_date: date
    quantity: int = Field(..., gt=0, le=100000)
    unit_cost: Decimal = Field(..., ge=0, max_digits=12, decimal_places=2)

    @field_validator("lot_number")
    @classmethod
    def lot_not_blank(cls, v: str) -> str:
        s = v.strip()
        if not s:
            raise ValueError("Lot number cannot be blank")
        return s


class PurchaseCreateRequest(BaseModel):
    supplier_id: int = Field(..., gt=0)
    purchased_at: Optional[datetime] = None
    items: List[PurchaseItemInput] = Field(..., min_length=1, max_length=50)


class SaleItemInput(BaseModel):
    product_id: int = Field(..., gt=0)
    quantity: int = Field(..., gt=0, le=10000)


class SaleCreateRequest(BaseModel):
    sold_at: Optional[datetime] = None
    items: List[SaleItemInput] = Field(..., min_length=1, max_length=50)
