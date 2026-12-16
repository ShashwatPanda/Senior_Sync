from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from database import get_db
import models, schemas
from services.ai_service import AIService

router = APIRouter(prefix="/api/health-chat", tags=["AI Health Chat Assistant"])

@router.post("/message", response_model=schemas.ChatMessageResponse)
def send_chat_message(query: schemas.ChatQuery, db: Session = Depends(get_db)):
    # 1. Fetch or Create Active Session
    session = None
    if query.session_id:
        session = db.query(models.ChatSession).filter(models.ChatSession.session_id == query.session_id).first()
    
    if not session:
        session = models.ChatSession(
            user_id=query.user_id,
            session_title=f"Consultation: {query.message[:30]}..."
        )
        db.add(session)
        db.commit()
        db.refresh(session)

    # 2. Save User Message
    user_msg = models.ChatMessage(
        session_id=session.session_id,
        sender="user",
        message_text=query.message
    )
    db.add(user_msg)
    db.commit()

    # 3. Generate AI Response
    ai_reply = AIService.generate_health_response(query.message)
    
    assistant_msg = models.ChatMessage(
        session_id=session.session_id,
        sender="assistant",
        message_text=ai_reply["message_text"],
        simplified_summary=ai_reply["simplified_summary"],
        safety_disclaimer=ai_reply["safety_disclaimer"]
    )
    db.add(assistant_msg)
    db.commit()
    db.refresh(assistant_msg)

    return assistant_msg

@router.get("/session/{session_id}/messages", response_model=List[schemas.ChatMessageResponse])
def get_session_messages(session_id: int, db: Session = Depends(get_db)):
    messages = db.query(models.ChatMessage).filter(models.ChatMessage.session_id == session_id).order_by(models.ChatMessage.sent_at.asc()).all()
    return messages
