from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from database import get_db
import models, schemas

router = APIRouter(prefix="/api/sign-language", tags=["Sign Language Directory"])

@router.get("/categories", response_model=List[schemas.SignCategoryResponse])
def get_categories(db: Session = Depends(get_db)):
    return db.query(models.SignCategory).all()

@router.get("/signs", response_model=List[schemas.SignResponse])
def get_signs(
    category_id: Optional[int] = None,
    is_emergency: Optional[int] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(models.SignSign)
    if category_id:
        query = query.filter(models.SignSign.category_id == category_id)
    if is_emergency is not None:
        query = query.filter(models.SignSign.is_emergency == is_emergency)
    if search:
        search_term = f"%{search}%"
        query = query.filter(
            (models.SignSign.sign_name.ilike(search_term)) |
            (models.SignSign.meaning_description.ilike(search_term))
        )
    return query.all()

@router.post("/bookmark/{user_id}/{sign_id}")
def toggle_bookmark(user_id: int, sign_id: int, db: Session = Depends(get_db)):
    existing = db.query(models.UserBookmark).filter(
        models.UserBookmark.user_id == user_id,
        models.UserBookmark.item_type == "sign_language",
        models.UserBookmark.item_id == sign_id
    ).first()

    if existing:
        db.delete(existing)
        db.commit()
        return {"status": "removed", "sign_id": sign_id}
    else:
        new_bm = models.UserBookmark(
            user_id=user_id,
            item_type="sign_language",
            item_id=sign_id
        )
        db.add(new_bm)
        db.commit()
        return {"status": "bookmarked", "sign_id": sign_id}
