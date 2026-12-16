from sqlalchemy import Column, Integer, String, Text, DateTime, Date, ForeignKey, Boolean, func
from sqlalchemy.orm import relationship
from database import Base

class User(Base):
    __tablename__ = "users"

    user_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    full_name = Column(String(150), nullable=False)
    email = Column(String(150), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(50), default="senior", nullable=False)
    preferred_font_size = Column(String(20), default="large")
    high_contrast = Column(Integer, default=0)
    created_at = Column(DateTime, server_default=func.now())

    prescriptions = relationship("PrescriptionRecord", back_populates="user", cascade="all, delete-orphan")
    chat_sessions = relationship("ChatSession", back_populates="user", cascade="all, delete-orphan")
    bookmarks = relationship("UserBookmark", back_populates="user", cascade="all, delete-orphan")


class TechGuide(Base):
    __tablename__ = "tech_guides"

    guide_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    term_or_app = Column(String(100), nullable=False)
    category = Column(String(50), nullable=False, index=True)
    definition = Column(Text, nullable=False)
    simple_explanation = Column(Text, nullable=False)
    example_usage = Column(Text, nullable=True)
    difficulty_level = Column(String(20), default="easy")
    icon_name = Column(String(50), default="HelpCircle")
    created_at = Column(DateTime, server_default=func.now())


class PrescriptionRecord(Base):
    __tablename__ = "prescription_records"

    prescription_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False, index=True)
    doctor_name = Column(String(150), nullable=True)
    clinic_or_hospital = Column(String(200), nullable=True)
    prescription_date = Column(Date, nullable=True)
    raw_ocr_text = Column(Text, nullable=True)
    image_path = Column(Text, nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, server_default=func.now())

    user = relationship("User", back_populates="prescriptions")
    medicines = relationship("PrescriptionMedicine", back_populates="prescription", cascade="all, delete-orphan")


class PrescriptionMedicine(Base):
    __tablename__ = "prescription_medicines"

    medicine_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    prescription_id = Column(Integer, ForeignKey("prescription_records.prescription_id", ondelete="CASCADE"), nullable=False, index=True)
    medicine_name = Column(String(150), nullable=False)
    dosage = Column(String(100), nullable=False)
    frequency = Column(String(100), nullable=False)
    timing = Column(String(100), nullable=False)
    purpose = Column(Text, nullable=False)
    safety_warning = Column(Text, nullable=True)
    duration_days = Column(Integer, nullable=True)
    created_at = Column(DateTime, server_default=func.now())

    prescription = relationship("PrescriptionRecord", back_populates="medicines")


class ChatSession(Base):
    __tablename__ = "chat_sessions"

    session_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False)
    session_title = Column(String(200), default="Health Consultation")
    started_at = Column(DateTime, server_default=func.now())

    user = relationship("User", back_populates="chat_sessions")
    messages = relationship("ChatMessage", back_populates="session", cascade="all, delete-orphan")


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    message_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    session_id = Column(Integer, ForeignKey("chat_sessions.session_id", ondelete="CASCADE"), nullable=False, index=True)
    sender = Column(String(20), nullable=False)
    message_text = Column(Text, nullable=False)
    simplified_summary = Column(Text, nullable=True)
    safety_disclaimer = Column(Text, nullable=True)
    sent_at = Column(DateTime, server_default=func.now())

    session = relationship("ChatSession", back_populates="messages")


class SignCategory(Base):
    __tablename__ = "sign_categories"

    category_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    category_name = Column(String(100), unique=True, nullable=False)
    description = Column(Text, nullable=True)
    icon_name = Column(String(50), default="HeartPulse")

    signs = relationship("SignSign", back_populates="category", cascade="all, delete-orphan")


class SignSign(Base):
    __tablename__ = "sign_signs"

    sign_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    category_id = Column(Integer, ForeignKey("sign_categories.category_id", ondelete="CASCADE"), nullable=False, index=True)
    sign_name = Column(String(100), nullable=False)
    meaning_description = Column(Text, nullable=False)
    usage_context = Column(String(100), nullable=True)
    image_url = Column(Text, nullable=True)
    video_url = Column(Text, nullable=True)
    is_emergency = Column(Integer, default=0)
    created_at = Column(DateTime, server_default=func.now())

    category = relationship("SignCategory", back_populates="signs")


class UserBookmark(Base):
    __tablename__ = "user_bookmarks"

    bookmark_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False)
    item_type = Column(String(50), nullable=False)
    item_id = Column(Integer, nullable=False)
    created_at = Column(DateTime, server_default=func.now())

    user = relationship("User", back_populates="bookmarks")
