from __future__ import annotations

import os
import uuid
from typing import Generator

from fastapi import Depends, FastAPI, Header, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import CheckConstraint, Index, String, create_engine, func, select, text
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./app.db")
connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(DATABASE_URL, connect_args=connect_args, future=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)


class Base(DeclarativeBase):
    pass


class Item(Base):
    __tablename__ = "items"
    __table_args__ = (
        CheckConstraint("length(title) >= 1 AND length(title) <= 120", name="ck_items_title_len"),
        Index("ix_items_tenant_created", "tenant_id", "id"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    tenant_id: Mapped[str] = mapped_column(String(64), nullable=False)
    owner_id: Mapped[str] = mapped_column(String(64), nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)


Base.metadata.create_all(bind=engine)

app = FastAPI(title="Abould Autopilot FastAPI Service", version="0.2.0")


class AuthContext(BaseModel):
    tenant_id: str
    user_id: str
    role: str = "member"


class ItemCreate(BaseModel):
    title: str = Field(min_length=1, max_length=120)


class ItemOut(BaseModel):
    id: str
    tenant_id: str
    owner_id: str
    title: str


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_auth(
    x_tenant_id: str | None = Header(default=None),
    x_user_id: str | None = Header(default=None),
    x_role: str = Header(default="member"),
) -> AuthContext:
    if not x_tenant_id or not x_user_id:
        raise HTTPException(status_code=401, detail="Missing tenant or user auth context")
    return AuthContext(tenant_id=x_tenant_id.strip(), user_id=x_user_id.strip(), role=x_role.strip().lower())


@app.get("/api/health")
def health(db: Session = Depends(get_db)) -> dict[str, str]:
    db.execute(text("SELECT 1"))
    return {"status": "ok"}


@app.get("/api/items")
def list_items(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    auth: AuthContext = Depends(get_auth),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    total = db.scalar(select(func.count()).select_from(Item).where(Item.tenant_id == auth.tenant_id)) or 0
    rows = db.scalars(
        select(Item).where(Item.tenant_id == auth.tenant_id).limit(limit).offset(offset)
    ).all()
    return {
        "total": total,
        "items": [ItemOut(id=r.id, tenant_id=r.tenant_id, owner_id=r.owner_id, title=r.title).model_dump() for r in rows],
    }


@app.post("/api/items", response_model=ItemOut, status_code=201)
def create_item(
    payload: ItemCreate,
    auth: AuthContext = Depends(get_auth),
    db: Session = Depends(get_db),
) -> ItemOut:
    item = Item(tenant_id=auth.tenant_id, owner_id=auth.user_id, title=payload.title.strip())
    db.add(item)
    db.commit()
    db.refresh(item)
    return ItemOut(id=item.id, tenant_id=item.tenant_id, owner_id=item.owner_id, title=item.title)


@app.delete("/api/items/{item_id}", status_code=204)
def delete_item(
    item_id: str,
    auth: AuthContext = Depends(get_auth),
    db: Session = Depends(get_db),
) -> None:
    item = db.scalar(select(Item).where(Item.id == item_id, Item.tenant_id == auth.tenant_id))
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    if item.owner_id != auth.user_id and auth.role != "admin":
        raise HTTPException(status_code=403, detail="Forbidden")
    db.delete(item)
    db.commit()
