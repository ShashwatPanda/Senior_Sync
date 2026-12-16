from database import SessionLocal, engine, Base
import models
from security import hash_password

def hash_pw(password: str) -> str:
    return hash_password(password)

def seed_database():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    # 1. Seed Users if empty
    if db.query(models.User).count() == 0:
        demo_senior = models.User(
            full_name="Grandpa Robert",
            email="robert@seniorsync.org",
            password_hash=hash_pw("senior123"),
            role="senior",
            preferred_font_size="large",
            high_contrast=0
        )
        demo_caregiver = models.User(
            full_name="Sarah (Caregiver)",
            email="sarah@seniorsync.org",
            password_hash=hash_pw("caregiver123"),
            role="caregiver",
            preferred_font_size="normal",
            high_contrast=0
        )
        db.add_all([demo_senior, demo_caregiver])
        db.commit()
        print("Seeded Demo Users.")

    # 2. Seed Tech Guides & Gen Z Slang if empty
    if db.query(models.TechGuide).count() == 0:
        guides = [
            models.TechGuide(
                term_or_app="No Cap",
                category="gen_z_slang",
                definition="Means 'no lie', 'for real', or 'truthfully'.",
                simple_explanation="When a younger person says 'no cap', they are assuring you that what they just said is completely true and not an exaggeration.",
                example_usage="'That homemade soup was delicious, no cap!'",
                difficulty_level="easy",
                icon_name="MessageSquare"
            ),
            models.TechGuide(
                term_or_app="Rizz",
                category="gen_z_slang",
                definition="Short for 'Charisma'. Ability to charm or attract people.",
                simple_explanation="If someone has 'rizz', it means they are charming, polite, and very good at speaking with others.",
                example_usage="'Grandpa has so much rizz when talking to old friends!'",
                difficulty_level="easy",
                icon_name="Smile"
            ),
            models.TechGuide(
                term_or_app="Bet",
                category="gen_z_slang",
                definition="An expression of agreement or confirmation. Means 'Yes', 'Okay', or 'Agreed!'.",
                simple_explanation="Instead of saying 'Yes, I agree', younger people simply reply with 'Bet!'",
                example_usage="Caregiver: 'Shall we go for a walk at 5 PM?' Senior: 'Bet!'",
                difficulty_level="easy",
                icon_name="CheckCircle"
            ),
            models.TechGuide(
                term_or_app="WhatsApp Video Call",
                category="app_guide",
                definition="Step-by-step guide to video calling family members on WhatsApp.",
                simple_explanation="1. Open WhatsApp.\n2. Tap your family member's name.\n3. Tap the green Camera icon at the top right.\n4. Hold your phone in front of your face and speak normally!",
                example_usage="Used daily to talk face-to-face with grandchildren living far away.",
                difficulty_level="medium",
                icon_name="Video"
            ),
            models.TechGuide(
                term_or_app="Online Digital Bill Payment",
                category="digital_security",
                definition="How to safely pay electricity & water bills using official banking apps.",
                simple_explanation="Always look for the green padlock icon in your browser URL bar. Never share your 4-digit PIN or OTP code with anyone over phone calls.",
                example_usage="Safe digital banking guidelines for seniors.",
                difficulty_level="medium",
                icon_name="ShieldCheck"
            )
        ]
        db.add_all(guides)
        db.commit()
        print("Seeded Tech Guides.")

    # 3. Seed Sign Language Categories & Signs if empty
    if db.query(models.SignCategory).count() == 0:
        cat_emergency = models.SignCategory(
            category_name="Emergency Signs",
            description="Critical sign language gestures for urgent medical or safety help.",
            icon_name="AlertTriangle"
        )
        cat_healthcare = models.SignCategory(
            category_name="Healthcare & Medical",
            description="Gestures to communicate symptoms, doctors, medicines, and body pain.",
            icon_name="Stethoscope"
        )
        cat_daily = models.SignCategory(
            category_name="Daily Communication",
            description="Everyday friendly gestures for greeting, eating, water, and family.",
            icon_name="Users"
        )
        db.add_all([cat_emergency, cat_healthcare, cat_daily])
        db.commit()

        # Fetch category IDs
        cat_emerg_id = cat_emergency.category_id
        cat_health_id = cat_healthcare.category_id
        cat_daily_id = cat_daily.category_id

        signs = [
            models.SignSign(
                category_id=cat_emerg_id,
                sign_name="HELP!",
                meaning_description="Place a flat hand under a closed fist thumbs-up and lift both hands upward towards chest.",
                usage_context="Emergency",
                image_url="https://images.unsplash.com/photo-1516585427167-9f4af9627e6c?w=400&auto=format&fit=crop",
                is_emergency=1
            ),
            models.SignSign(
                category_id=cat_emerg_id,
                sign_name="PAIN / HURT",
                meaning_description="Point index fingers towards each other near the area of body that hurts and jab them lightly.",
                usage_context="Emergency / Medical",
                image_url="https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?w=400&auto=format&fit=crop",
                is_emergency=1
            ),
            models.SignSign(
                category_id=cat_health_id,
                sign_name="DOCTOR",
                meaning_description="Tap the fingertips of your bent hand against the wrist of your opposite arm like checking a pulse.",
                usage_context="Medical Clinic",
                image_url="https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=400&auto=format&fit=crop",
                is_emergency=0
            ),
            models.SignSign(
                category_id=cat_health_id,
                sign_name="MEDICINE / PILL",
                meaning_description="Tap your middle finger into the palm of your open opposite hand and twist back and forth.",
                usage_context="Pharmacy / Home",
                image_url="https://images.unsplash.com/photo-1471864190281-a93a3070b6de?w=400&auto=format&fit=crop",
                is_emergency=0
            ),
            models.SignSign(
                category_id=cat_daily_id,
                sign_name="THANK YOU",
                meaning_description="Touch the fingertips of your dominant hand to your lips, then move your hand forward and down toward the person.",
                usage_context="Daily Greeting",
                image_url="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop",
                is_emergency=0
            ),
            models.SignSign(
                category_id=cat_daily_id,
                sign_name="WATER",
                meaning_description="Make a 'W' shape with 3 middle fingers and tap your index finger on your chin twice.",
                usage_context="Daily Needs",
                image_url="https://images.unsplash.com/photo-1548839140-29a749e1bc4e?w=400&auto=format&fit=crop",
                is_emergency=0
            )
        ]
        db.add_all(signs)
        db.commit()
        print("Seeded Sign Language Directory.")

    # 4. Seed Sample Prescription for Demo Senior
    user = db.query(models.User).filter(models.User.email == "robert@seniorsync.org").first()
    if user and db.query(models.PrescriptionRecord).count() == 0:
        prescription = models.PrescriptionRecord(
            user_id=user.user_id,
            doctor_name="Dr. A. K. Sharma, M.D.",
            clinic_or_hospital="City Heart Clinic",
            prescription_date=None,
            raw_ocr_text="Rx: Amlovas 5mg (Morning), Metformin 500mg (Twice daily), Atorva 10mg (Bedtime)",
            notes="Regular Monthly Heart & Sugar Prescription"
        )
        db.add(prescription)
        db.commit()

        meds = [
            models.PrescriptionMedicine(
                prescription_id=prescription.prescription_id,
                medicine_name="Amlovas 5 mg (Amlodipine)",
                dosage="5 mg (1 Tablet)",
                frequency="Once Daily (Morning)",
                timing="After Breakfast",
                purpose="Controls blood pressure & keeps your heart healthy.",
                safety_warning="Take every morning at the same time.",
                duration_days=30
            ),
            models.PrescriptionMedicine(
                prescription_id=prescription.prescription_id,
                medicine_name="Metformin 500 mg",
                dosage="500 mg (1 Tablet)",
                frequency="Twice Daily (Morning & Night)",
                timing="After Meals",
                purpose="Manages blood sugar levels for diabetes.",
                safety_warning="Always take with or after meals to prevent stomach discomfort.",
                duration_days=30
            )
        ]
        db.add_all(meds)
        db.commit()
        print("Seeded Sample Prescription.")

    db.close()

if __name__ == "__main__":
    seed_database()
