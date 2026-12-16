from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from database import get_db
import models, schemas

router = APIRouter(prefix="/api/tech-decoder", tags=["Gen Z & Tech Decoder"])

@router.get("/guides", response_model=List[schemas.TechGuideResponse])
def get_tech_guides(
    category: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(models.TechGuide)
    if category:
        query = query.filter(models.TechGuide.category == category)
    if search:
        search_term = f"%{search}%"
        query = query.filter(
            (models.TechGuide.term_or_app.ilike(search_term)) |
            (models.TechGuide.definition.ilike(search_term)) |
            (models.TechGuide.simple_explanation.ilike(search_term))
        )
    return query.all()

@router.post("/guides", response_model=schemas.TechGuideResponse)
def create_tech_guide(guide: schemas.TechGuideCreate, db: Session = Depends(get_db)):
    db_guide = models.TechGuide(**guide.dict())
    db.add(db_guide)
    db.commit()
    db.refresh(db_guide)
    return db_guide
