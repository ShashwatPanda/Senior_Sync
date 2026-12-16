from pydantic import BaseModel, EmailStr
from typing import List, Optional
from datetime import datetime, date

# Auth & User Schemas
class UserRegister(BaseModel):
    full_name: str
    email: str
    password: str
    role: Optional[str] = "senior"

class UserLogin(BaseModel):
    email: str
    password: str

class UserResponse(BaseModel):
    user_id: int
    full_name: str
    email: str
    role: str
    preferred_font_size: str
    high_contrast: int

    class Config:
        from_attributes = True

# Tech Guide Schemas
class TechGuideCreate(BaseModel):
    term_or_app: str
    category: str
    definition: str
    simple_explanation: str
    example_usage: Optional[str] = None
    difficulty_level: Optional[str] = "easy"
    icon_name: Optional[str] = "HelpCircle"

class TechGuideResponse(TechGuideCreate):
    guide_id: int
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True

# Prescription Schemas
class MedicineSchema(BaseModel):
    medicine_name: str
    dosage: str
    frequency: str
    timing: str
    purpose: str
    safety_warning: Optional[str] = None
    duration_days: Optional[int] = 7

class PrescriptionResponse(BaseModel):
    prescription_id: int
    doctor_name: Optional[str] = None
    clinic_or_hospital: Optional[str] = None
    prescription_date: Optional[date] = None
    raw_ocr_text: Optional[str] = None
    image_path: Optional[str] = None
    notes: Optional[str] = None
    medicines: List[MedicineSchema] = []

    class Config:
        from_attributes = True

# Health Chat Schemas
class ChatQuery(BaseModel):
    user_id: int
    session_id: Optional[int] = None
    message: str

class ChatMessageResponse(BaseModel):
    message_id: int
    sender: str
    message_text: str
    simplified_summary: Optional[str] = None
    safety_disclaimer: Optional[str] = None
    sent_at: Optional[datetime] = None

    class Config:
        from_attributes = True

# Sign Language Schemas
class SignResponse(BaseModel):
    sign_id: int
    category_id: int
    sign_name: str
    meaning_description: str
    usage_context: Optional[str] = None
    image_url: Optional[str] = None
    video_url: Optional[str] = None
    is_emergency: int

    class Config:
        from_attributes = True

class SignCategoryResponse(BaseModel):
    category_id: int
    category_name: str
    description: Optional[str] = None
    icon_name: Optional[str] = "HeartPulse"

    class Config:
        from_attributes = True
