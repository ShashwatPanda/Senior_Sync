from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from database import get_db
import models, schemas
from security import hash_password, verify_password, create_auth_token, is_valid_email, ALLOWED_ROLES

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

def hash_pw(password: str) -> str:
    return hash_password(password)

@router.post("/register", response_model=schemas.UserResponse)
def register_user(user_data: schemas.UserRegister, db: Session = Depends(get_db)):
    email_clean = user_data.email.strip().lower()
    if not is_valid_email(email_clean):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    if len(user_data.password) < 6 or len(user_data.password) > 128:
        raise HTTPException(status_code=400, detail="Password must be between 6 and 128 characters.")
    role_clean = (user_data.role or "senior").strip().lower()
    if role_clean not in ALLOWED_ROLES:
        raise HTTPException(status_code=400, detail="Role must be 'senior' or 'caregiver'.")

    existing = db.query(models.User).filter(models.User.email == email_clean).first()
    if existing:
        raise HTTPException(status_code=400, detail="An account with this email already exists.")
    
    new_user = models.User(
        full_name=user_data.full_name.strip(),
        email=email_clean,
        password_hash=hash_pw(user_data.password),
        role=role_clean,
        preferred_font_size="large",
        high_contrast=0
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return new_user

@router.post("/login", response_model=schemas.UserResponse)
def login_user(login_data: schemas.UserLogin, db: Session = Depends(get_db)):
    email_clean = login_data.email.strip().lower()
    user = db.query(models.User).filter(models.User.email == email_clean).first()
    valid, needs_rehash = verify_password(login_data.password, user.password_hash) if user else (False, False)
    if not user or not valid:
        raise HTTPException(status_code=401, detail="Invalid email or password. Please check your credentials.")
    if needs_rehash:
        user.password_hash = hash_password(login_data.password)
        db.commit()
    return user

@router.post("/demo-senior-login", response_model=schemas.UserResponse)
def demo_senior_login(db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == "robert@seniorsync.org").first()
    if not user:
        user = models.User(
            full_name="Grandpa Robert",
            email="robert@seniorsync.org",
            password_hash=hash_pw("senior123"),
            role="senior",
            preferred_font_size="large",
            high_contrast=0
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    return user
