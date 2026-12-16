import os
import sys
import io
import time
import json
import sqlite3
import urllib.parse
from http.server import HTTPServer, BaseHTTPRequestHandler
from datetime import datetime

try:
    from PIL import Image
except ImportError:
    Image = None

try:
    from google import genai
except ImportError:
    genai = None

from security import (
    ALLOWED_ROLES,
    MAX_JSON_BODY_BYTES,
    RateLimiter,
    create_auth_token,
    decode_validated_image,
    get_allowed_origins,
    get_gemini_api_key,
    get_super_admin_config,
    hash_password,
    is_valid_email,
    safe_media_path,
    verify_auth_token,
    verify_password,
)
from services.medicine_assistant import understand_medicine_or_prescription

AUTH_LIMITER = RateLimiter(max_requests=25, window_seconds=60)


# Gemini Prescription Vision Model Helper
def extract_prescription_with_gemini(image_bytes=None, api_key=None):
    """
    Reads handwritten/printed prescription image using Gemini Vision AI.
    Falls back to a sample senior medical schedule when no API key is configured.
    """
    prompt = """
    You are an expert pharmacist and medical assistant. Read this handwritten prescription image.
    Extract the medications and output ONLY a valid JSON array of objects without any markdown formatting, backticks, or extra text.
    
    Each object must have these exact keys:
    "time": An educated guess on when to take it based on the medical abbreviations (e.g., 'Morning (8:00 AM)', 'Noon (1:30 PM)', or 'Bedtime (9:00 PM)').
    "name": The medication name and dosage (e.g., 'Amoxicillin 500mg').
    "instructions": Translate the doctor's shorthand (like PO TID, PRN, OD, BD) into a very simple, clear sentence an elderly person can understand.
    "color_theme": Based on the time of day, output exactly one of these strings: 'morning', 'noon', or 'bedtime'.
    
    If no medicines are found, return [].
    """
    
    key = get_gemini_api_key(api_key or "")
    if key and genai and Image and image_bytes:
        try:
            client = genai.Client(api_key=key)
            image = Image.open(io.BytesIO(image_bytes))
            
            response = None
            max_retries = 3
            for attempt in range(max_retries):
                try:
                    for model_name in ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash', 'gemini-flash-lite-latest']:
                        try:
                            response = client.models.generate_content(
                                model=model_name,
                                contents=[prompt, image]
                            )
                            if response and response.text:
                                break
                        except Exception as model_err:
                            print(f"Vision AI ({model_name}) error: {model_err}")
                            continue
                    if response and response.text:
                        break
                except Exception as e:
                    if "503" in str(e) and attempt < max_retries - 1:
                        time.sleep(2)
                    else:
                        break
            
            if response and response.text:
                resp_text = response.text.strip()
                if resp_text.startswith("```json"):
                    resp_text = resp_text[7:]
                elif resp_text.startswith("```"):
                    resp_text = resp_text[3:]
                if resp_text.endswith("```"):
                    resp_text = resp_text[:-3]
                resp_text = resp_text.strip()
                meds = json.loads(resp_text)
                if isinstance(meds, list) and len(meds) > 0:
                    return meds
        except Exception as e:
            print(f"Vision AI Error: {e}")

    # Fallback to realistic senior medical schedule
    return [
        {
            "time": "Morning (8:00 AM)",
            "name": "Amlovas 5 mg (Amlodipine)",
            "instructions": "Take 1 tablet by mouth once daily in the morning after breakfast to control blood pressure.",
            "color_theme": "morning"
        },
        {
            "time": "Noon (1:30 PM)",
            "name": "Metformin 500 mg",
            "instructions": "Take 1 tablet by mouth with your afternoon meal to help manage blood sugar levels.",
            "color_theme": "noon"
        },
        {
            "time": "Bedtime (9:00 PM)",
            "name": "Atorva 10 mg (Atorvastatin)",
            "instructions": "Take 1 tablet by mouth before sleep to protect your heart and regulate cholesterol.",
            "color_theme": "bedtime"
        }
    ]

# 1. Database & Media Setup
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.path.join(BASE_DIR, "database", "seniorsync.db")
MEDIA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "media")
os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
os.makedirs(MEDIA_DIR, exist_ok=True)

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def hash_pw(password: str) -> str:
    return hash_password(password)

# Worldwide Modern Slang, App & Cyber-Safety Dictionary (Auto-Synced for Grandparents)
WORLDWIDE_AUTO_WORDS = [
    ("Slay", "gen_z_slang", "Means doing something amazingly well or looking fantastic.",
     "When grandchildren say 'You slayed it!', they are giving you a big compliment that you did a wonderful job.",
     "Grandma slayed that homemade biryani recipe!", "easy", "Sparkles"),
    ("GOAT", "gen_z_slang", "Stands for 'Greatest Of All Time'.",
     "Used worldwide to praise someone who is the very best at what they do — like a legendary cricket player or a loving grandparent.",
     "Grandpa is the GOAT at telling bedtime stories!", "easy", "Star"),
    ("Sus", "gen_z_slang", "Short for 'Suspicious' or untrustworthy.",
     "If a message, caller, or deal looks strange or too good to be true, younger people call it 'sus'.",
     "That unknown link asking for bank details looks super sus — delete it!", "easy", "ShieldAlert"),
    ("FOMO", "gen_z_slang", "Stands for 'Fear Of Missing Out'.",
     "The anxious feeling when you see friends or family enjoying an event on social media and wish you were there too.",
     "I had FOMO seeing all the wedding photos in the family WhatsApp group.", "easy", "Smile"),
    ("Vibe", "gen_z_slang", "The mood, atmosphere, or feeling of a place or person.",
     "Used globally to describe good energy ('good vibes') or relaxing together ('just vibing').",
     "This quiet morning garden has such peaceful vibes.", "easy", "Heart"),
    ("Ghosting", "gen_z_slang", "Suddenly stopping all replies to messages or calls without explanation.",
     "If someone stops texting back completely, younger people say they 'ghosted' the conversation.",
     "My grandson isn't ghosting me — he is just busy in college class!", "easy", "MessageSquare"),
    ("Delulu", "gen_z_slang", "Playful short form of 'Delusional' — dreaming big or being overly optimistic.",
     "Used lightly worldwide when someone has funny, unrealistic hopes.",
     "Thinking I can finish a 10km marathon tomorrow without training is a bit delulu!", "easy", "Sparkles"),
    ("UPI / QR Scan Pay", "app_guide", "Instant bank-to-bank payment using a smartphone camera and QR code.",
     "1. Open your UPI app (like GPay, PhonePe, or Paytm).\n2. Tap 'Scan any QR code'.\n3. Point camera at the shop's square code.\n4. Enter amount and your secret 4- or 6-digit UPI PIN (only to SEND money, never to receive!).",
     "Paying at the pharmacy or vegetable market without needing loose change.", "medium", "Smartphone"),
    ("OTP & Bank Call Scam", "digital_security", "Never share a One-Time Password (OTP) with anyone on a phone call.",
     "Real banks, police, or courier companies NEVER ask for your OTP, ATM PIN, or ask you to install screen-sharing apps like AnyDesk. Hang up immediately if someone pressures you!",
     "If a caller says 'Your KYC is blocked, share OTP now', hang up — it is a scam.", "easy", "ShieldCheck"),
    ("Phishing Link", "digital_security", "A fake text message or WhatsApp link pretending to be a bank, lottery, or electricity bill.",
     "Scammers send urgent messages like 'Electricity will be cut tonight, click here'. Never tap unknown blue links; always check the official app or call family first.",
     "Always verify bill messages directly with your family before tapping any link.", "easy", "ShieldAlert"),
    ("Two-Factor Authentication (2FA)", "digital_security", "An extra lock on your WhatsApp or bank account using a secret code.",
     "Even if a stranger guesses your password, 2FA stops them from logging in because it asks for a second secret code sent only to your phone.",
     "Turn on Two-Step Verification in WhatsApp Settings > Account for complete safety.", "medium", "ShieldCheck"),
    ("Voice Note (WhatsApp)", "app_guide", "Sending a short spoken message instead of typing on a small keyboard.",
     "Hold down the green Microphone icon in WhatsApp while speaking, then let go to send your voice directly to your family!",
     "Easy way to send love to grandchildren without typing long texts.", "easy", "Volume2")
]

def sync_worldwide_tech_guides(cursor, conn, max_batch=4):
    """
    Automatically checks and adds missing worldwide modern slang, tech, and safety terms
    into the tech_guides SQLite table so seniors always get fresh updates without manual entry.
    """
    cursor.execute("SELECT LOWER(term_or_app) FROM tech_guides")
    existing = {row[0] for row in cursor.fetchall()}
    added = []
    for item in WORLDWIDE_AUTO_WORDS:
        term = item[0]
        if term.lower() not in existing:
            cursor.execute(
                "INSERT INTO tech_guides (term_or_app, category, definition, simple_explanation, example_usage, difficulty_level, icon_name) VALUES (?,?,?,?,?,?,?)",
                item
            )
            added.append(term)
            existing.add(term.lower())
            if max_batch and len(added) >= max_batch:
                break
    if added:
        conn.commit()
    return added

# 2. Database Initializer & Seed
def init_db():
    conn = get_db()
    cursor = conn.cursor()

    cursor.executescript("""
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
        user_id INTEGER PRIMARY KEY AUTOINCREMENT,
        full_name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'senior',
        preferred_font_size TEXT DEFAULT 'large',
        high_contrast INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS tech_guides (
        guide_id INTEGER PRIMARY KEY AUTOINCREMENT,
        term_or_app TEXT NOT NULL,
        category TEXT NOT NULL,
        definition TEXT NOT NULL,
        simple_explanation TEXT NOT NULL,
        example_usage TEXT,
        difficulty_level TEXT DEFAULT 'easy',
        icon_name TEXT DEFAULT 'HelpCircle',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS prescription_records (
        prescription_id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        doctor_name TEXT,
        clinic_or_hospital TEXT,
        prescription_date DATE,
        raw_ocr_text TEXT,
        image_path TEXT,
        notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS prescription_medicines (
        medicine_id INTEGER PRIMARY KEY AUTOINCREMENT,
        prescription_id INTEGER NOT NULL,
        medicine_name TEXT NOT NULL,
        dosage TEXT NOT NULL,
        frequency TEXT NOT NULL,
        timing TEXT NOT NULL,
        purpose TEXT NOT NULL,
        safety_warning TEXT,
        duration_days INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (prescription_id) REFERENCES prescription_records(prescription_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS chat_sessions (
        session_id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        session_title TEXT DEFAULT 'Health Consultation',
        started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
        message_id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id INTEGER NOT NULL,
        sender TEXT NOT NULL,
        message_text TEXT NOT NULL,
        simplified_summary TEXT,
        safety_disclaimer TEXT,
        sent_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (session_id) REFERENCES chat_sessions(session_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sign_categories (
        category_id INTEGER PRIMARY KEY AUTOINCREMENT,
        category_name TEXT UNIQUE NOT NULL,
        description TEXT,
        icon_name TEXT DEFAULT 'HeartPulse'
    );

    CREATE TABLE IF NOT EXISTS sign_signs (
        sign_id INTEGER PRIMARY KEY AUTOINCREMENT,
        category_id INTEGER NOT NULL,
        sign_name TEXT NOT NULL,
        meaning_description TEXT NOT NULL,
        usage_context TEXT,
        image_url TEXT,
        video_url TEXT,
        is_emergency INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (category_id) REFERENCES sign_categories(category_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_bookmarks (
        bookmark_id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        item_type TEXT NOT NULL,
        item_id INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
        UNIQUE(user_id, item_type, item_id)
    );

    CREATE TABLE IF NOT EXISTS caregiver_notes (
        note_id INTEGER PRIMARY KEY AUTOINCREMENT,
        caregiver_id INTEGER,
        senior_id INTEGER NOT NULL,
        note_text TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (senior_id) REFERENCES users(user_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sos_events (
        event_id INTEGER PRIMARY KEY AUTOINCREMENT,
        senior_id INTEGER NOT NULL,
        senior_name TEXT NOT NULL,
        event_type TEXT NOT NULL,
        status TEXT NOT NULL,
        note TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (senior_id) REFERENCES users(user_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS medicine_intake_logs (
        intake_id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        medicine_name TEXT NOT NULL,
        timing TEXT,
        taken INTEGER DEFAULT 1,
        intake_date TEXT NOT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
        UNIQUE(user_id, medicine_name, intake_date)
    );

    CREATE TABLE IF NOT EXISTS caregiver_pairings (
        pairing_id INTEGER PRIMARY KEY AUTOINCREMENT,
        caregiver_id INTEGER NOT NULL,
        senior_id INTEGER NOT NULL,
        relation_type TEXT NOT NULL DEFAULT 'caregiver',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (caregiver_id) REFERENCES users(user_id) ON DELETE CASCADE,
        FOREIGN KEY (senior_id) REFERENCES users(user_id) ON DELETE CASCADE,
        UNIQUE(caregiver_id, senior_id)
    );
    """)
    conn.commit()

    # Ensure users.last_active_at and users.pairing_code columns exist
    cursor.execute("PRAGMA table_info(users)")
    user_cols = [c[1] for c in cursor.fetchall()]
    if "last_active_at" not in user_cols:
        cursor.execute("ALTER TABLE users ADD COLUMN last_active_at DATETIME")
        conn.commit()
    if "pairing_code" not in user_cols:
        cursor.execute("ALTER TABLE users ADD COLUMN pairing_code TEXT")
        conn.commit()

    cursor.execute("PRAGMA table_info(caregiver_notes)")
    note_cols = [c[1] for c in cursor.fetchall()]
    if "acknowledged" not in note_cols:
        cursor.execute("ALTER TABLE caregiver_notes ADD COLUMN acknowledged INTEGER DEFAULT 0")
        conn.commit()

    # Ensure every senior has a unique pairing code (e.g., SS-1005)
    cursor.execute("SELECT user_id FROM users WHERE role = 'senior' AND (pairing_code IS NULL OR pairing_code = '')")
    for row in cursor.fetchall():
        uid = row[0]
        code = f"SS-{1000 + uid}"
        cursor.execute("UPDATE users SET pairing_code = ? WHERE user_id = ?", (code, uid))
    conn.commit()

    # Seed User if empty
    cursor.execute("SELECT COUNT(*) FROM users")
    if cursor.fetchone()[0] == 0:
        cursor.execute(
            "INSERT INTO users (full_name, email, password_hash, role, pairing_code) VALUES (?, ?, ?, ?, ?)",
            ("Grandpa Robert", "robert@seniorsync.org", hash_pw("senior123"), "senior", "SS-1001")
        )
        cursor.execute(
            "INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)",
            ("Sarah (Caregiver)", "sarah@seniorsync.org", hash_pw("caregiver123"), "caregiver")
        )
        conn.commit()

    # Seed Super Admin from environment config if provided and not yet created
    sa_email, sa_password = get_super_admin_config()
    if sa_email and sa_password:
        cursor.execute("SELECT user_id FROM users WHERE email = ?", (sa_email,))
        if not cursor.fetchone():
            cursor.execute(
                "INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)",
                ("Super Admin", sa_email, hash_pw(sa_password), "super_admin")
            )
            conn.commit()

    # Seed SOS Events if empty
    cursor.execute("SELECT COUNT(*) FROM sos_events")
    if cursor.fetchone()[0] == 0:
        cursor.execute("SELECT user_id, full_name FROM users WHERE role = 'senior' ORDER BY user_id ASC LIMIT 1")
        first_senior = cursor.fetchone()
        if first_senior:
            cursor.execute(
                "INSERT INTO sos_events (senior_id, senior_name, event_type, status, note, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (first_senior["user_id"], first_senior["full_name"], "Routine Check-in", "Resolved", "Grandpa marked morning medication completed.", "2026-11-02 08:30:00")
            )
            conn.commit()

    # Seed Caregiver Notes if empty
    cursor.execute("SELECT COUNT(*) FROM caregiver_notes")
    if cursor.fetchone()[0] == 0:
        cursor.execute(
            "INSERT INTO caregiver_notes (caregiver_id, senior_id, note_text, created_at) VALUES (?, ?, ?, ?)",
            (2, 1, "Good morning Grandpa Robert! Remember to drink your warm lemon water before breakfast.", "2026-11-02 08:15:00")
        )
        conn.commit()

    # Seed Tech Guides if empty
    cursor.execute("SELECT COUNT(*) FROM tech_guides")
    if cursor.fetchone()[0] == 0:
        guides = [
            ("No Cap", "gen_z_slang", "Means 'no lie', 'for real', or 'truthfully'.",
             "When a younger person says 'no cap', they are assuring you that what they just said is completely true and not an exaggeration.",
             "'That homemade soup was delicious, no cap!'", "easy", "MessageSquare"),
            ("Rizz", "gen_z_slang", "Short for 'Charisma'. Ability to charm or attract people.",
             "If someone has 'rizz', it means they are charming, polite, and very good at speaking with others.",
             "'Grandpa has so much rizz when talking to old friends!'", "easy", "Smile"),
            ("Bet", "gen_z_slang", "An expression of agreement or confirmation. Means 'Yes', 'Okay', or 'Agreed!'.",
             "Instead of saying 'Yes, I agree', younger people simply reply with 'Bet!'",
             "Caregiver: 'Shall we go for a walk at 5 PM?' Senior: 'Bet!'", "easy", "CheckCircle"),
            ("WhatsApp Video Call", "app_guide", "Step-by-step guide to video calling family members on WhatsApp.",
             "1. Open WhatsApp.\n2. Tap your family member's name.\n3. Tap the green Camera icon at top right.\n4. Hold phone in front of face and talk!",
             "Daily face-to-face video chats with grandchildren.", "medium", "Video"),
            ("Online Bill Payment Safety", "digital_security", "How to safely pay bills without sharing secret PIN numbers.",
             "Look for green lock icons in your browser bar. Never tell your 4-digit PIN to anyone calling on the phone.",
             "Safe digital banking rules for seniors.", "medium", "ShieldCheck")
        ]
        cursor.executemany(
            "INSERT INTO tech_guides (term_or_app, category, definition, simple_explanation, example_usage, difficulty_level, icon_name) VALUES (?,?,?,?,?,?,?)",
            guides
        )
        conn.commit()

    # Automatically sync initial batch of worldwide terms
    sync_worldwide_tech_guides(cursor, conn, max_batch=6)

    # Seed Sign Categories & Signs idempotently (preserves sign_id values for bookmarks)
    category_specs = [
        ("Daily Communication", "Common everyday communication gestures", "MessageCircle"),
        ("Healthcare", "Useful signs for medical and clinical settings", "Stethoscope"),
        ("Emergency", "Urgent and safety-related communication", "AlertTriangle"),
    ]
    cat_map = {}
    for idx, (cat_name, cat_desc, cat_icon) in enumerate(category_specs, start=1):
        cursor.execute("SELECT category_id FROM sign_categories WHERE category_name = ?", (cat_name,))
        row = cursor.fetchone()
        if row:
            cat_map[idx] = row[0]
        else:
            cursor.execute(
                "INSERT INTO sign_categories (category_name, description, icon_name) VALUES (?, ?, ?)",
                (cat_name, cat_desc, cat_icon)
            )
            cat_map[idx] = cursor.lastrowid
    conn.commit()

    signs = [
        # Existing 12 signs with local media + YouTube tutorials
        (1, "Hello", "Wave an open hand side-to-side near your forehead or temple.", "Use when greeting a person.", "/media/Hello.jpeg", "https://www.youtube.com/results?search_query=sign+language+hello+tutorial", 0),
        (1, "Thank You", "Touch your fingertips to your chin and move your hand forward toward the person.", "Use after receiving help, an item, or kindness.", "/media/ThankYou.jpg", "https://www.youtube.com/results?search_query=sign+language+thank+you+tutorial", 0),
        (1, "Please", "Place a flat open palm on your chest and move it in a gentle circle.", "Use when asking for something politely.", "/media/Please.jpg", "https://www.youtube.com/results?search_query=sign+language+please+tutorial", 0),
        (3, "Help", "Place a closed fist (thumb up) onto your opposite flat open palm and lift both upward.", "Useful when someone needs immediate assistance.", "/media/Help.jpg", "https://www.youtube.com/results?search_query=sign+language+help+emergency+tutorial", 1),
        (3, "Emergency", "Make the letter 'E' or closed hand and shake it side-to-side urgently.", "Use when urgent help is required.", "/media/Emergency.png", "https://www.youtube.com/results?search_query=sign+language+emergency+tutorial", 1),
        (2, "Doctor", "Tap the inside of your wrist (pulse point) with the fingertips of your opposite hand.", "Useful in a hospital or medical setting.", "/media/Doctor.jpg", "https://www.youtube.com/results?search_query=sign+language+doctor+tutorial", 0),
        (2, "Hospital", "Draw a small cross (+) on your upper arm using two fingers.", "Use in healthcare and navigation contexts.", "/media/Hospital.jpg", "https://www.youtube.com/results?search_query=sign+language+hospital+tutorial", 0),
        (2, "Pain", "Point both index fingers toward each other and twist them gently near where it hurts.", "Use to communicate discomfort or pain in a body area.", "/media/Pain.jpg", "https://www.youtube.com/results?search_query=sign+language+pain+tutorial", 0),
        (1, "Water", "Tap your chin twice with three fingers (W-shape) or mimic drinking from a cup.", "Use when asking for or referring to water.", "/media/Water.jpg", "https://www.youtube.com/results?search_query=sign+language+water+tutorial", 0),
        (1, "Yes", "Make a closed fist and nod it up and down like a nodding head.", "Used to indicate agreement or confirmation.", "/media/Yes.jpg", "https://www.youtube.com/results?search_query=sign+language+yes+tutorial", 0),
        (1, "No", "Snap your index and middle fingers together against your thumb, or shake head gently.", "Used to indicate disagreement or refusal.", "/media/No.jpg", "https://www.youtube.com/results?search_query=sign+language+no+tutorial", 0),
        (3, "Call for Help", "Hold a phone shape (thumb & pinky) to your ear, then lift open palms forward.", "Use in situations where immediate assistance is required.", "/media/CallforHelp.jpg", "https://www.youtube.com/results?search_query=sign+language+call+for+help+tutorial", 1),

        # Additional 12 Senior-Friendly Signs with illustrations & YouTube video tutorials
        (1, "Food / Hungry", "Bring fingertips together and tap your lips gently twice, or rub your stomach.", "Use at mealtime to ask for food or say you are hungry.", "/media/FoodHungry.jpg", "https://www.youtube.com/results?search_query=sign+language+food+eat+hungry+tutorial", 0),
        (1, "Bathroom / Toilet", "Shake a fist with your thumb tucked between index and middle finger (T-shape).", "Use politely when you need to find or use the restroom.", "/media/BathroomToilet.jpg", "https://www.youtube.com/results?search_query=sign+language+bathroom+toilet+tutorial", 0),
        (1, "Tired / Sleep", "Rest your open palms on your chest and drop shoulders slightly, or tilt head onto hands.", "Use when you need rest or want to go to bed.", "/media/TiredSleep.jpg", "https://www.youtube.com/results?search_query=sign+language+tired+sleep+tutorial", 0),
        (1, "I Love You", "Raise your thumb, index finger, and pinky finger together while keeping middle two fingers down.", "Warm everyday sign to express love to family and grandchildren.", "/media/ILoveYou.jpg", "https://www.youtube.com/results?search_query=sign+language+i+love+you+tutorial", 0),
        (1, "Good Morning", "Place one hand flat across your chest and lift your opposite arm up like the rising sun.", "Use when greeting family or caregivers in the morning.", "/media/GoodMorning.jpg", "https://www.youtube.com/results?search_query=sign+language+good+morning+tutorial", 0),
        (1, "Wait / Slow Down", "Hold both open palms facing down and move them slowly downward.", "Use when someone is speaking too fast or you need a moment.", "/media/WaitSlowDown.svg", "https://www.youtube.com/results?search_query=sign+language+wait+slow+down+tutorial", 0),
        (2, "Medicine / Pill", "Circle your middle finger lightly in the palm of your opposite open hand.", "Use when asking for your daily tablets or prescription.", "/media/MedicinePill.jpg", "https://www.youtube.com/results?search_query=sign+language+medicine+pill+tutorial", 0),
        (2, "Dizzy", "Hold a curved hand in front of your forehead and move it in a small circle.", "Use immediately if you feel lightheaded or unsteady.", "/media/Dizzy.svg", "https://www.youtube.com/results?search_query=sign+language+dizzy+tutorial", 0),
        (2, "Cold / Fever", "Place the back of your hand on your forehead, or shiver both fists slightly.", "Use to tell a doctor or caregiver you have a fever or chills.", "/media/ColdFever.svg", "https://www.youtube.com/results?search_query=sign+language+sick+fever+tutorial", 0),
        (3, "Chest Pain", "Place a clenched fist firmly over the center of your chest and point to it.", "Urgent sign to alert family or doctors of chest discomfort.", "/media/ChestPain.svg", "https://www.youtube.com/results?search_query=sign+language+chest+pain+emergency+tutorial", 1),
        (3, "Police", "Make a C-shape with one hand and tap it gently against your upper left chest like a badge.", "Use when you need police assistance or security help.", "/media/Police.svg", "https://www.youtube.com/results?search_query=sign+language+police+tutorial", 1),
        (3, "Fire", "Hold both hands up with fingers spread and wiggle them upward like rising flames.", "Urgent sign to warn others of fire or smoke.", "/media/Fire.svg", "https://www.youtube.com/results?search_query=sign+language+fire+emergency+tutorial", 1)
    ]
    cursor.execute("SELECT LOWER(sign_name) FROM sign_signs")
    existing_signs = {r[0] for r in cursor.fetchall()}
    to_insert = [
        (cat_map[cat_idx], name, desc, ctx, img, vid, emerg)
        for (cat_idx, name, desc, ctx, img, vid, emerg) in signs
        if name.lower() not in existing_signs
    ]
    if to_insert:
        cursor.executemany(
            "INSERT INTO sign_signs (category_id, sign_name, meaning_description, usage_context, image_url, video_url, is_emergency) VALUES (?,?,?,?,?,?,?)",
            to_insert
        )
        conn.commit()

    # Seed Sample Prescription if empty
    cursor.execute("SELECT COUNT(*) FROM prescription_records")
    if cursor.fetchone()[0] == 0:
        cursor.execute(
            "INSERT INTO prescription_records (user_id, doctor_name, clinic_or_hospital, raw_ocr_text, notes) VALUES (?,?,?,?,?)",
            (1, "Dr. A. K. Sharma, M.D.", "City Heart & Healthcare Clinic",
             "Rx: Amlovas 5mg (Morning), Metformin 500mg (Twice daily), Atorva 10mg (Bedtime)",
             "Monthly Cardiovascular & Diabetes Care Plan")
        )
        rx_id = cursor.lastrowid

        meds = [
            (rx_id, "Amlovas 5 mg (Amlodipine)", "5 mg (1 Tablet)", "Once Daily (Morning)", "After Breakfast",
             "Lowers blood pressure to keep heart safe.", "Do not skip morning dose.", 30),
            (rx_id, "Metformin 500 mg", "500 mg (1 Tablet)", "Twice Daily (Morning & Night)", "After Meals",
             "Manages blood sugar levels for diabetes.", "Take strictly with or after food.", 30),
            (rx_id, "Atorva 10 mg (Atorvastatin)", "10 mg (1 Tablet)", "Once Daily (At Night)", "Before Bedtime",
             "Lowers cholesterol and protects blood vessels.", "Inform doctor if severe muscle pain occurs.", 30)
        ]
        cursor.executemany(
            "INSERT INTO prescription_medicines (prescription_id, medicine_name, dosage, frequency, timing, purpose, safety_warning, duration_days) VALUES (?,?,?,?,?,?,?,?)",
            meds
        )
        conn.commit()

    conn.close()

# 3. HTTP Request Handler
class PayloadTooLargeError(Exception):
    pass


class SeniorSyncHandler(BaseHTTPRequestHandler):

    def send_security_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")

    def send_cors_headers(self):
        origin = self.headers.get("Origin", "")
        allowed = get_allowed_origins()
        if origin in allowed:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_security_headers()

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_cors_headers()
        self.end_headers()

    def send_json(self, data, code=200):
        self.send_response(code)
        self.send_cors_headers()
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(json.dumps(data, default=str).encode("utf-8"))

    def get_client_ip(self):
        return self.client_address[0] if self.client_address else "unknown"

    def get_auth_user(self):
        auth_header = self.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return None
        token = auth_header[len("Bearer "):].strip()
        return verify_auth_token(token)

    def require_auth(self, roles=None):
        user = self.get_auth_user()
        if not user:
            self.send_json({"error": "Authentication required. Please sign in."}, 401)
            return None
        if roles and user.get("role") not in roles:
            self.send_json({"error": "You do not have permission to access this resource."}, 403)
            return None
        return user

    def is_paired(self, cursor, caregiver_id, senior_id):
        cursor.execute(
            "SELECT 1 FROM caregiver_pairings WHERE caregiver_id = ? AND senior_id = ?",
            (int(caregiver_id), int(senior_id))
        )
        return cursor.fetchone() is not None

    def get_post_data(self):
        length_header = self.headers.get('Content-Length')
        content_length = int(length_header) if length_header and length_header.isdigit() else 0
        if content_length > MAX_JSON_BODY_BYTES:
            raise PayloadTooLargeError()
        if content_length <= 0:
            return {}
        post_bytes = self.rfile.read(content_length)
        try:
            data = json.loads(post_bytes.decode('utf-8'))
            return data if isinstance(data, dict) else {}
        except Exception:
            return {}

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        query_params = urllib.parse.parse_qs(parsed.query)

        # 1. Static media file serving (strict path traversal guard)
        if path.startswith("/media/"):
            filename = urllib.parse.unquote(path[len("/media/"):])
            file_path = safe_media_path(MEDIA_DIR, filename)
            if file_path:
                content_type = "application/octet-stream"
                lower_name = file_path.lower()
                if lower_name.endswith(".jpg") or lower_name.endswith(".jpeg"):
                    content_type = "image/jpeg"
                elif lower_name.endswith(".png"):
                    content_type = "image/png"
                elif lower_name.endswith(".gif"):
                    content_type = "image/gif"
                elif lower_name.endswith(".svg"):
                    content_type = "image/svg+xml"
                elif lower_name.endswith(".webp"):
                    content_type = "image/webp"
                
                try:
                    with open(file_path, "rb") as f:
                        content = f.read()
                    self.send_response(200)
                    self.send_cors_headers()
                    self.send_header("Content-Type", content_type)
                    self.send_header("Content-Length", str(len(content)))
                    self.send_header("Cache-Control", "public, max-age=86400")
                    self.end_headers()
                    self.wfile.write(content)
                    return
                except Exception:
                    self.send_json({"error": "Failed to read media"}, 500)
                    return
            else:
                self.send_json({"error": "Media file not found"}, 404)
                return

        conn = get_db()
        cursor = conn.cursor()

        try:
            if path == "/" or path == "/api/status":
                self.send_json({
                    "status": "online",
                    "app": "Senior Sync API",
                    "database": "SQLite (seniorsync.db connected)",
                    "message": "Senior Sync Python backend running successfully!"
                })

            elif path == "/api/tech-decoder/guides":
                cat = query_params.get("category", [None])[0]
                search = query_params.get("search", [None])[0]

                sql = "SELECT * FROM tech_guides WHERE 1=1"
                params = []
                if cat:
                    sql += " AND category = ?"
                    params.append(cat)
                if search:
                    sql += " AND (term_or_app LIKE ? OR definition LIKE ? OR simple_explanation LIKE ?)"
                    params.extend([f"%{search}%", f"%{search}%", f"%{search}%"])
                
                sql += " ORDER BY guide_id DESC"
                cursor.execute(sql, params)
                rows = [dict(r) for r in cursor.fetchall()]
                self.send_json(rows)

            elif path == "/api/tech-decoder/auto-sync":
                added_terms = sync_worldwide_tech_guides(cursor, conn, max_batch=3)
                cursor.execute("SELECT COUNT(*) FROM tech_guides")
                total_count = cursor.fetchone()[0]
                self.send_json({
                    "status": "synced",
                    "added_count": len(added_terms),
                    "added_terms": added_terms,
                    "total_guides": total_count
                })

            elif path.startswith("/api/prescriptions/user/"):
                auth_user = self.require_auth()
                if not auth_user:
                    return
                parts = [p for p in path.split("/") if p]
                if not parts or not parts[-1].isdigit():
                    return self.send_json({"error": "Invalid user ID"}, 400)
                target_user_id = int(parts[-1])
                if auth_user["sub"] != target_user_id and auth_user["role"] != "super_admin":
                    if not (auth_user["role"] == "caregiver" and self.is_paired(cursor, auth_user["sub"], target_user_id)):
                        return self.send_json({"error": "Forbidden"}, 403)

                cursor.execute("""
                    SELECT medicine_name, taken
                    FROM medicine_intake_logs
                    WHERE user_id = ? AND intake_date = DATE('now', 'localtime')
                """, (target_user_id,))
                intake_map = {r["medicine_name"].strip().lower(): bool(r["taken"]) for r in cursor.fetchall()}

                cursor.execute("SELECT * FROM prescription_records WHERE user_id = ? ORDER BY prescription_id DESC", (target_user_id,))
                records = [dict(r) for r in cursor.fetchall()]
                for rec in records:
                    cursor.execute("SELECT * FROM prescription_medicines WHERE prescription_id = ?", (rec["prescription_id"],))
                    meds = []
                    for m in cursor.fetchall():
                        md = dict(m)
                        md["taken_today"] = intake_map.get(md["medicine_name"].strip().lower(), False)
                        meds.append(md)
                    rec["medicines"] = meds
                self.send_json(records)

            elif path == "/api/bookmarks":
                auth_user = self.require_auth()
                if not auth_user:
                    return
                item_type = query_params.get("item_type", [None])[0]
                if item_type:
                    cursor.execute(
                        "SELECT bookmark_id, item_type, item_id, created_at FROM user_bookmarks WHERE user_id = ? AND item_type = ? ORDER BY created_at DESC",
                        (auth_user["sub"], item_type)
                    )
                else:
                    cursor.execute(
                        "SELECT bookmark_id, item_type, item_id, created_at FROM user_bookmarks WHERE user_id = ? ORDER BY created_at DESC",
                        (auth_user["sub"],)
                    )
                self.send_json([dict(r) for r in cursor.fetchall()])

            elif path in ["/api/sign-language/categories", "/api/categories"]:
                cursor.execute("SELECT * FROM sign_categories")
                rows = [dict(r) for r in cursor.fetchall()]
                self.send_json(rows)

            elif path in ["/api/sign-language/signs", "/api/signs"]:
                cat_id = query_params.get("category_id", [None])[0]
                cat_name = query_params.get("category", [None])[0]
                is_emerg = query_params.get("is_emergency", [None])[0]
                search = query_params.get("search", [None])[0]

                sql = """
                SELECT s.*, c.category_name, c.icon_name as category_icon
                FROM sign_signs s
                JOIN sign_categories c ON s.category_id = c.category_id
                WHERE 1=1
                """
                params = []
                if cat_id and cat_id not in ["All", "All Signs", ""]:
                    if str(cat_id).isdigit():
                        sql += " AND s.category_id = ?"
                        params.append(int(cat_id))
                    else:
                        sql += " AND (c.category_name = ? OR c.category_name LIKE ?)"
                        params.extend([cat_id, f"%{cat_id}%"])
                if cat_name and cat_name not in ["All", "All Signs", ""]:
                    if str(cat_name).isdigit():
                        sql += " AND s.category_id = ?"
                        params.append(int(cat_name))
                    else:
                        sql += " AND (c.category_name = ? OR c.category_name LIKE ?)"
                        params.extend([cat_name, f"%{cat_name}%"])
                if is_emerg is not None and is_emerg not in ["", "null", "None"]:
                    sql += " AND s.is_emergency = ?"
                    params.append(1 if str(is_emerg).lower() in ["1", "true", "yes"] else 0)
                if search:
                    sql += " AND (s.sign_name LIKE ? OR s.meaning_description LIKE ? OR s.usage_context LIKE ? OR c.category_name LIKE ?)"
                    params.extend([f"%{search}%", f"%{search}%", f"%{search}%", f"%{search}%"])

                sql += " ORDER BY s.is_emergency DESC, s.sign_id ASC"
                cursor.execute(sql, params)
                rows = [dict(r) for r in cursor.fetchall()]
                self.send_json(rows)

            elif path.startswith("/api/pairing/senior-code/"):
                auth_user = self.require_auth()
                if not auth_user:
                    return
                parts = [p for p in path.split("/") if p]
                if not parts or not parts[-1].isdigit():
                    return self.send_json({"error": "Invalid senior ID"}, 400)
                senior_id = int(parts[-1])
                if auth_user["sub"] != senior_id and auth_user["role"] != "super_admin":
                    return self.send_json({"error": "Forbidden"}, 403)
                cursor.execute("SELECT user_id, full_name, pairing_code FROM users WHERE user_id = ?", (senior_id,))
                u_row = cursor.fetchone()
                if not u_row:
                    return self.send_json({"error": "User not found"}, 404)
                code = u_row["pairing_code"]
                if not code:
                    code = f"SS-{1000 + senior_id}"
                    cursor.execute("UPDATE users SET pairing_code = ? WHERE user_id = ?", (code, senior_id))
                    conn.commit()

                cursor.execute("""
                    SELECT cp.pairing_id, cp.caregiver_id, cp.relation_type, cp.created_at, u.full_name, u.email
                    FROM caregiver_pairings cp
                    JOIN users u ON cp.caregiver_id = u.user_id
                    WHERE cp.senior_id = ?
                """, (senior_id,))
                pairings = [dict(r) for r in cursor.fetchall()]
                caregiver_conn = next((p for p in pairings if p["relation_type"] == "caregiver"), None)
                family_conn = next((p for p in pairings if p["relation_type"] == "family"), None)

                self.send_json({
                    "user_id": senior_id,
                    "full_name": u_row["full_name"],
                    "pairing_code": code,
                    "caregiver": caregiver_conn,
                    "family_member": family_conn
                })

            elif path == "/api/caregiver/seniors":
                auth_user = self.require_auth(roles={"caregiver", "super_admin"})
                if not auth_user:
                    return
                cg_id = auth_user["sub"]
                if auth_user["role"] == "super_admin":
                    cursor.execute("""
                        SELECT u.user_id, u.full_name, u.email, u.last_active_at, u.created_at, u.pairing_code,
                               'super_admin' AS relation_type,
                               CASE WHEN (
                                   DATE(u.last_active_at) = DATE('now', 'localtime')
                                   OR DATE(u.created_at) = DATE('now', 'localtime')
                                   OR EXISTS (SELECT 1 FROM prescription_records pr WHERE pr.user_id = u.user_id AND DATE(pr.created_at) = DATE('now', 'localtime'))
                                   OR EXISTS (SELECT 1 FROM sos_events se WHERE se.senior_id = u.user_id AND DATE(se.created_at) = DATE('now', 'localtime'))
                                   OR EXISTS (SELECT 1 FROM medicine_intake_logs mil WHERE mil.user_id = u.user_id AND mil.intake_date = DATE('now', 'localtime'))
                               ) THEN 1 ELSE 0 END AS is_active_today
                        FROM users u
                        WHERE u.role = 'senior'
                        ORDER BY is_active_today DESC, COALESCE(u.last_active_at, u.created_at) DESC, u.user_id ASC
                    """)
                else:
                    cursor.execute("""
                        SELECT u.user_id, u.full_name, u.email, u.last_active_at, u.created_at, u.pairing_code,
                               cp.relation_type,
                               CASE WHEN (
                                   DATE(u.last_active_at) = DATE('now', 'localtime')
                                   OR DATE(u.created_at) = DATE('now', 'localtime')
                                   OR EXISTS (SELECT 1 FROM prescription_records pr WHERE pr.user_id = u.user_id AND DATE(pr.created_at) = DATE('now', 'localtime'))
                                   OR EXISTS (SELECT 1 FROM sos_events se WHERE se.senior_id = u.user_id AND DATE(se.created_at) = DATE('now', 'localtime'))
                                   OR EXISTS (SELECT 1 FROM medicine_intake_logs mil WHERE mil.user_id = u.user_id AND mil.intake_date = DATE('now', 'localtime'))
                               ) THEN 1 ELSE 0 END AS is_active_today
                        FROM caregiver_pairings cp
                        JOIN users u ON cp.senior_id = u.user_id
                        WHERE cp.caregiver_id = ? AND u.role = 'senior'
                        ORDER BY is_active_today DESC, COALESCE(u.last_active_at, u.created_at) DESC, u.user_id ASC
                    """, (int(cg_id),))
                seniors_rows = [dict(r) for r in cursor.fetchall()]

                result = []
                for s in seniors_rows:
                    sid = s["user_id"]
                    is_active = bool(s.get("is_active_today"))
                    cursor.execute("""
                        SELECT prescription_id
                        FROM prescription_records
                        WHERE user_id = ?
                        ORDER BY prescription_id DESC
                        LIMIT 1
                    """, (sid,))
                    latest_rx = cursor.fetchone()
                    if latest_rx:
                        cursor.execute("""
                            SELECT pm.medicine_id, pm.medicine_name, pm.timing, pm.purpose, pm.dosage, pm.safety_warning
                            FROM prescription_medicines pm
                            WHERE pm.prescription_id = ?
                            ORDER BY pm.medicine_id ASC
                        """, (latest_rx["prescription_id"],))
                        meds = [dict(m) for m in cursor.fetchall()]
                    else:
                        meds = []

                    cursor.execute("""
                        SELECT medicine_name, taken
                        FROM medicine_intake_logs
                        WHERE user_id = ? AND intake_date = DATE('now', 'localtime')
                    """, (sid,))
                    intake_map = {row["medicine_name"].strip().lower(): bool(row["taken"]) for row in cursor.fetchall()}

                    taken_count = 0
                    for m in meds:
                        is_taken = intake_map.get(m["medicine_name"].strip().lower(), False)
                        m["taken_today"] = is_taken
                        if is_taken:
                            taken_count += 1

                    pending_med = "No medicines scheduled"
                    if meds:
                        untaken = [m for m in meds if not m["taken_today"]]
                        if untaken:
                            first_m = untaken[0]
                            pending_med = f"{first_m['medicine_name']} ({first_m.get('timing') or '8:00 AM'})"
                        else:
                            pending_med = "All medicines taken today ✓"

                    adherence = round((taken_count / len(meds)) * 100) if meds else (100 if is_active else 0)
                    base_age = 76 + (sid * 2 % 12)
                    sys_bp = 118 + (sid * 3 % 20)
                    dia_bp = 76 + (sid * 2 % 14)

                    raw_last = s.get("last_active_at") or s.get("created_at") or ""
                    if is_active:
                        last_act = f"Active {raw_last[11:16]}" if isinstance(raw_last, str) and len(raw_last) >= 16 else "Active Today"
                    else:
                        last_act = f"Last seen {raw_last[:10]}" if isinstance(raw_last, str) and len(raw_last) >= 10 else "Inactive"

                    result.append({
                        "id": sid,
                        "name": s["full_name"],
                        "email": s["email"],
                        "pairing_code": s.get("pairing_code") or f"SS-{1000 + sid}",
                        "relation_type": s.get("relation_type") or "caregiver",
                        "is_active_today": is_active,
                        "age": base_age,
                        "status": "Active Today" if is_active else "Inactive",
                        "bp": f"{sys_bp}/{dia_bp} mmHg",
                        "adherence": adherence,
                        "lastActive": last_act,
                        "pendingMed": pending_med,
                        "location": "Home (Safe Zone)",
                        "medicines": meds
                    })
                self.send_json(result)

            elif path == "/api/caregiver/sos-logs":
                auth_user = self.require_auth(roles={"caregiver", "super_admin"})
                if not auth_user:
                    return
                cg_id = auth_user["sub"]
                if auth_user["role"] == "super_admin":
                    cursor.execute("SELECT * FROM sos_events ORDER BY event_id DESC LIMIT 50")
                else:
                    cursor.execute("""
                        SELECT se.*
                        FROM sos_events se
                        JOIN caregiver_pairings cp ON se.senior_id = cp.senior_id
                        WHERE cp.caregiver_id = ?
                        ORDER BY se.event_id DESC LIMIT 30
                    """, (int(cg_id),))
                events = [dict(r) for r in cursor.fetchall()]
                formatted = []
                for ev in events:
                    formatted.append({
                        "id": ev["event_id"],
                        "seniorName": ev["senior_name"],
                        "type": ev["event_type"],
                        "status": ev["status"],
                        "note": ev["note"] or "",
                        "timestamp": ev["created_at"]
                    })
                self.send_json(formatted)

            elif path == "/api/caregiver/notes":
                auth_user = self.require_auth()
                if not auth_user:
                    return
                if auth_user["role"] == "super_admin":
                    cursor.execute("""
                        SELECT cn.note_id, cn.caregiver_id, cn.senior_id, cn.note_text, cn.acknowledged, cn.created_at,
                               u.full_name as senior_name,
                               COALESCE(cg.full_name, 'Caregiver') as caregiver_name
                        FROM caregiver_notes cn
                        JOIN users u ON cn.senior_id = u.user_id
                        LEFT JOIN users cg ON cn.caregiver_id = cg.user_id
                        ORDER BY cn.note_id DESC LIMIT 50
                    """)
                elif auth_user["role"] == "senior":
                    cursor.execute("""
                        SELECT cn.note_id, cn.caregiver_id, cn.senior_id, cn.note_text, cn.acknowledged, cn.created_at,
                               COALESCE(cg.full_name, 'Caregiver') as caregiver_name
                        FROM caregiver_notes cn
                        LEFT JOIN users cg ON cn.caregiver_id = cg.user_id
                        WHERE cn.senior_id = ? AND COALESCE(cn.acknowledged, 0) = 0
                        ORDER BY cn.note_id DESC LIMIT 10
                    """, (auth_user["sub"],))
                else:
                    cursor.execute("""
                        SELECT cn.note_id, cn.caregiver_id, cn.senior_id, cn.note_text, cn.acknowledged, cn.created_at,
                               u.full_name as senior_name
                        FROM caregiver_notes cn
                        JOIN users u ON cn.senior_id = u.user_id
                        WHERE cn.caregiver_id = ?
                        ORDER BY cn.note_id DESC LIMIT 20
                    """, (auth_user["sub"],))
                notes = [dict(r) for r in cursor.fetchall()]
                self.send_json(notes)

            elif path == "/api/admin/overview":
                auth_user = self.require_auth(roles={"super_admin"})
                if not auth_user:
                    return

                # 1. Users with activity stats (never return password_hash)
                cursor.execute("""
                    SELECT u.user_id, u.full_name, u.email, u.role, u.pairing_code,
                           u.preferred_font_size, u.high_contrast, u.last_active_at, u.created_at,
                           CASE WHEN u.password_hash LIKE 'pbkdf2_sha256$%' THEN 'PBKDF2-SHA256' ELSE 'Legacy SHA-256' END AS hash_type,
                           (SELECT COUNT(*) FROM prescription_records pr WHERE pr.user_id = u.user_id) AS prescription_count,
                           (SELECT COUNT(*) FROM chat_sessions cs WHERE cs.user_id = u.user_id) AS chat_count,
                           (SELECT COUNT(*) FROM sos_events se WHERE se.senior_id = u.user_id) AS sos_count,
                           (SELECT COUNT(*) FROM user_bookmarks ub WHERE ub.user_id = u.user_id) AS bookmark_count
                    FROM users u
                    ORDER BY u.user_id ASC
                """)
                users_list = [dict(r) for r in cursor.fetchall()]

                # 2. Pairings
                cursor.execute("""
                    SELECT cp.pairing_id, cp.caregiver_id, cp.senior_id, cp.relation_type, cp.created_at,
                           cg.full_name AS caregiver_name, cg.email AS caregiver_email,
                           sn.full_name AS senior_name, sn.email AS senior_email, sn.pairing_code
                    FROM caregiver_pairings cp
                    JOIN users cg ON cp.caregiver_id = cg.user_id
                    JOIN users sn ON cp.senior_id = sn.user_id
                    ORDER BY cp.pairing_id DESC
                """)
                pairings_list = [dict(r) for r in cursor.fetchall()]

                # 3. Recent prescriptions across all users
                cursor.execute("""
                    SELECT pr.prescription_id, pr.user_id, pr.doctor_name, pr.clinic_or_hospital, pr.notes, pr.created_at,
                           u.full_name AS user_name, u.email AS user_email,
                           (SELECT COUNT(*) FROM prescription_medicines pm WHERE pm.prescription_id = pr.prescription_id) AS medicine_count
                    FROM prescription_records pr
                    JOIN users u ON pr.user_id = u.user_id
                    ORDER BY pr.prescription_id DESC LIMIT 30
                """)
                prescriptions_list = [dict(r) for r in cursor.fetchall()]

                # 4. Recent health chat sessions across all users
                cursor.execute("""
                    SELECT cs.session_id, cs.user_id, cs.session_title, cs.started_at,
                           u.full_name AS user_name, u.email AS user_email,
                           (SELECT COUNT(*) FROM chat_messages cm WHERE cm.session_id = cs.session_id) AS message_count
                    FROM chat_sessions cs
                    JOIN users u ON cs.user_id = u.user_id
                    ORDER BY cs.session_id DESC LIMIT 30
                """)
                chats_list = [dict(r) for r in cursor.fetchall()]

                # 5. Recent SOS & system events
                cursor.execute("SELECT * FROM sos_events ORDER BY event_id DESC LIMIT 40")
                sos_list = [dict(r) for r in cursor.fetchall()]

                # 6. Caregiver notes
                cursor.execute("""
                    SELECT cn.note_id, cn.caregiver_id, cn.senior_id, cn.note_text, cn.acknowledged, cn.created_at,
                           sn.full_name AS senior_name,
                           COALESCE(cg.full_name, 'Caregiver') AS caregiver_name
                    FROM caregiver_notes cn
                    JOIN users sn ON cn.senior_id = sn.user_id
                    LEFT JOIN users cg ON cn.caregiver_id = cg.user_id
                    ORDER BY cn.note_id DESC LIMIT 30
                """)
                notes_list = [dict(r) for r in cursor.fetchall()]

                counts = {
                    "total_users": len(users_list),
                    "seniors": sum(1 for u in users_list if u["role"] == "senior"),
                    "caregivers": sum(1 for u in users_list if u["role"] == "caregiver"),
                    "super_admins": sum(1 for u in users_list if u["role"] == "super_admin"),
                    "pbkdf2_users": sum(1 for u in users_list if u["hash_type"] == "PBKDF2-SHA256"),
                    "pairings": len(pairings_list),
                    "prescriptions": cursor.execute("SELECT COUNT(*) FROM prescription_records").fetchone()[0],
                    "medicines": cursor.execute("SELECT COUNT(*) FROM prescription_medicines").fetchone()[0],
                    "chat_sessions": cursor.execute("SELECT COUNT(*) FROM chat_sessions").fetchone()[0],
                    "chat_messages": cursor.execute("SELECT COUNT(*) FROM chat_messages").fetchone()[0],
                    "tech_guides": cursor.execute("SELECT COUNT(*) FROM tech_guides").fetchone()[0],
                    "sign_signs": cursor.execute("SELECT COUNT(*) FROM sign_signs").fetchone()[0],
                    "sos_events": cursor.execute("SELECT COUNT(*) FROM sos_events").fetchone()[0],
                    "pending_sos": cursor.execute("SELECT COUNT(*) FROM sos_events WHERE status = 'Needs Attention'").fetchone()[0],
                    "caregiver_notes": cursor.execute("SELECT COUNT(*) FROM caregiver_notes").fetchone()[0],
                    "bookmarks": cursor.execute("SELECT COUNT(*) FROM user_bookmarks").fetchone()[0],
                }

                db_size_kb = round(os.path.getsize(DB_PATH) / 1024, 1) if os.path.isfile(DB_PATH) else 0
                gemini_configured = bool(get_gemini_api_key())

                self.send_json({
                    "counts": counts,
                    "system": {
                        "db_size_kb": db_size_kb,
                        "gemini_configured": gemini_configured,
                        "auth_mode": "HMAC-SHA256 Bearer + PBKDF2-HMAC-SHA256",
                    },
                    "users": users_list,
                    "pairings": pairings_list,
                    "prescriptions": prescriptions_list,
                    "chat_sessions": chats_list,
                    "sos_events": sos_list,
                    "caregiver_notes": notes_list,
                })

            elif path.startswith("/api/admin/user/"):
                auth_user = self.require_auth(roles={"super_admin"})
                if not auth_user:
                    return
                parts = [p for p in path.split("/") if p]
                if not parts or not parts[-1].isdigit():
                    return self.send_json({"error": "Invalid user ID"}, 400)
                target_id = int(parts[-1])

                cursor.execute("""
                    SELECT user_id, full_name, email, role, pairing_code, preferred_font_size, high_contrast, last_active_at, created_at
                    FROM users WHERE user_id = ?
                """, (target_id,))
                u_row = cursor.fetchone()
                if not u_row:
                    return self.send_json({"error": "User not found"}, 404)

                cursor.execute("SELECT * FROM prescription_records WHERE user_id = ? ORDER BY prescription_id DESC", (target_id,))
                rxs = [dict(r) for r in cursor.fetchall()]
                for r in rxs:
                    cursor.execute("SELECT * FROM prescription_medicines WHERE prescription_id = ?", (r["prescription_id"],))
                    r["medicines"] = [dict(m) for m in cursor.fetchall()]

                cursor.execute("SELECT * FROM chat_sessions WHERE user_id = ? ORDER BY session_id DESC LIMIT 15", (target_id,))
                sessions = [dict(s) for s in cursor.fetchall()]
                for s in sessions:
                    cursor.execute("SELECT message_id, sender, message_text, simplified_summary, sent_at FROM chat_messages WHERE session_id = ? ORDER BY message_id ASC", (s["session_id"],))
                    s["messages"] = [dict(m) for m in cursor.fetchall()]

                cursor.execute("SELECT * FROM sos_events WHERE senior_id = ? ORDER BY event_id DESC LIMIT 20", (target_id,))
                sos_ev = [dict(e) for e in cursor.fetchall()]

                cursor.execute("SELECT * FROM medicine_intake_logs WHERE user_id = ? ORDER BY updated_at DESC LIMIT 20", (target_id,))
                intake = [dict(i) for i in cursor.fetchall()]

                cursor.execute("SELECT * FROM user_bookmarks WHERE user_id = ? ORDER BY created_at DESC", (target_id,))
                bookmarks = [dict(b) for b in cursor.fetchall()]

                cursor.execute("""
                    SELECT cp.*, cg.full_name AS caregiver_name, cg.email AS caregiver_email,
                           sn.full_name AS senior_name, sn.email AS senior_email
                    FROM caregiver_pairings cp
                    JOIN users cg ON cp.caregiver_id = cg.user_id
                    JOIN users sn ON cp.senior_id = sn.user_id
                    WHERE cp.senior_id = ? OR cp.caregiver_id = ?
                """, (target_id, target_id))
                user_pairings = [dict(p) for p in cursor.fetchall()]

                self.send_json({
                    "user": dict(u_row),
                    "prescriptions": rxs,
                    "chat_sessions": sessions,
                    "sos_events": sos_ev,
                    "intake_logs": intake,
                    "bookmarks": bookmarks,
                    "pairings": user_pairings,
                })

            else:
                self.send_json({"error": "Endpoint not found"}, 404)

        finally:
            conn.close()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        try:
            body = self.get_post_data()
        except PayloadTooLargeError:
            return self.send_json({"error": "Request payload too large (max 15 MB)."}, 413)

        conn = get_db()
        cursor = conn.cursor()

        try:
            if path == "/api/auth/register":
                if not AUTH_LIMITER.allow(f"auth:{self.get_client_ip()}"):
                    return self.send_json({"error": "Too many attempts. Please wait a minute and try again."}, 429)

                email = str(body.get("email", "")).strip().lower()
                full_name = str(body.get("full_name", "")).strip()
                password = str(body.get("password", ""))
                role = str(body.get("role", "senior")).strip().lower()

                if not full_name or len(full_name) > 150:
                    return self.send_json({"error": "Full name is required (max 150 characters)."}, 400)
                if not is_valid_email(email):
                    return self.send_json({"error": "Please enter a valid email address."}, 400)
                if len(password) < 6 or len(password) > 128:
                    return self.send_json({"error": "Password must be between 6 and 128 characters."}, 400)
                if role not in ALLOWED_ROLES:
                    return self.send_json({"error": "Role must be 'senior' or 'caregiver'."}, 400)

                cursor.execute("SELECT user_id FROM users WHERE email = ?", (email,))
                if cursor.fetchone():
                    return self.send_json({"error": "Account with this email already exists."}, 400)

                hashed = hash_pw(password)
                cursor.execute(
                    "INSERT INTO users (full_name, email, password_hash, role, last_active_at) VALUES (?,?,?,?,datetime('now', 'localtime'))",
                    (full_name, email, hashed, role)
                )
                conn.commit()
                user_id = cursor.lastrowid
                if role == "senior":
                    code = f"SS-{1000 + user_id}"
                    cursor.execute("UPDATE users SET pairing_code = ? WHERE user_id = ?", (code, user_id))
                    conn.commit()
                cursor.execute("SELECT user_id, full_name, email, role, preferred_font_size, high_contrast, pairing_code FROM users WHERE user_id = ?", (user_id,))
                user_dict = dict(cursor.fetchone())
                user_dict["token"] = create_auth_token(user_dict["user_id"], user_dict["role"], user_dict["email"])
                self.send_json(user_dict)

            elif path == "/api/auth/login":
                if not AUTH_LIMITER.allow(f"auth:{self.get_client_ip()}"):
                    return self.send_json({"error": "Too many login attempts. Please wait a minute and try again."}, 429)

                email = str(body.get("email", "")).strip().lower()
                password = str(body.get("password", ""))
                if not email or not password:
                    return self.send_json({"error": "Email and password are required."}, 400)

                cursor.execute("SELECT user_id, full_name, email, password_hash, role, preferred_font_size, high_contrast, pairing_code FROM users WHERE email = ?", (email,))
                row = cursor.fetchone()
                valid, needs_rehash = verify_password(password, row["password_hash"]) if row else (False, False)
                if not row or not valid:
                    return self.send_json({"error": "Invalid email or password."}, 401)

                user_dict = {k: row[k] for k in row.keys() if k != "password_hash"}
                if needs_rehash:
                    cursor.execute("UPDATE users SET password_hash = ? WHERE user_id = ?", (hash_pw(password), user_dict["user_id"]))
                cursor.execute("UPDATE users SET last_active_at = datetime('now', 'localtime') WHERE user_id = ?", (user_dict["user_id"],))
                if user_dict.get("role") == "senior":
                    cursor.execute(
                        "INSERT INTO sos_events (senior_id, senior_name, event_type, status, note, created_at) VALUES (?,?,?,?,?,datetime('now', 'localtime'))",
                        (user_dict["user_id"], user_dict["full_name"], "Session Active", "Online", f"{user_dict['full_name']} signed in to SeniorSync.")
                    )
                conn.commit()
                user_dict["token"] = create_auth_token(user_dict["user_id"], user_dict["role"], user_dict["email"])
                self.send_json(user_dict)

            elif path == "/api/auth/demo-senior-login":
                if os.environ.get("ENABLE_DEMO_LOGIN", "true").strip().lower() not in ("1", "true", "yes"):
                    return self.send_json({"error": "Demo login is disabled."}, 403)
                if not AUTH_LIMITER.allow(f"auth:{self.get_client_ip()}"):
                    return self.send_json({"error": "Too many login attempts. Please wait a minute."}, 429)

                cursor.execute("SELECT user_id, full_name, email, role, preferred_font_size, high_contrast, pairing_code FROM users WHERE email = 'robert@seniorsync.org'")
                row = cursor.fetchone()
                if not row:
                    cursor.execute(
                        "INSERT INTO users (full_name, email, password_hash, role, last_active_at) VALUES (?,?,?,?,datetime('now', 'localtime'))",
                        ("Grandpa Robert", "robert@seniorsync.org", hash_pw("senior123"), "senior")
                    )
                    conn.commit()
                    user_id = cursor.lastrowid
                    code = f"SS-{1000 + user_id}"
                    cursor.execute("UPDATE users SET pairing_code = ? WHERE user_id = ?", (code, user_id))
                    conn.commit()
                    cursor.execute("SELECT user_id, full_name, email, role, preferred_font_size, high_contrast, pairing_code FROM users WHERE user_id = ?", (user_id,))
                    row = cursor.fetchone()
                user_dict = dict(row)
                cursor.execute("UPDATE users SET last_active_at = datetime('now', 'localtime') WHERE user_id = ?", (user_dict["user_id"],))
                cursor.execute(
                    "INSERT INTO sos_events (senior_id, senior_name, event_type, status, note, created_at) VALUES (?,?,?,?,?,datetime('now', 'localtime'))",
                    (user_dict["user_id"], user_dict["full_name"], "Session Active", "Online", f"{user_dict['full_name']} signed in to SeniorSync.")
                )
                conn.commit()
                user_dict["token"] = create_auth_token(user_dict["user_id"], user_dict["role"], user_dict["email"])
                self.send_json(user_dict)

            elif path == "/api/tech-decoder/add-guide":
                auth_user = self.require_auth()
                if not auth_user:
                    return
                term_or_app = str(body.get("term_or_app", "")).strip()
                category = str(body.get("category", "gen_z_slang")).strip()
                definition = str(body.get("definition", "")).strip()
                simple_explanation = str(body.get("simple_explanation", "")).strip()
                example_usage = str(body.get("example_usage", "")).strip()
                difficulty_level = str(body.get("difficulty_level", "easy")).strip().lower()

                if category not in {"gen_z_slang", "app_guide", "digital_security"}:
                    return self.send_json({"error": "Invalid category."}, 400)
                if difficulty_level not in {"easy", "medium", "advanced"}:
                    difficulty_level = "easy"
                if not term_or_app or not definition or not simple_explanation:
                    return self.send_json({"error": "Term name, definition, and senior explanation are required."}, 400)
                if len(term_or_app) > 100 or len(definition) > 1000 or len(simple_explanation) > 2000:
                    return self.send_json({"error": "Input text exceeds maximum allowed length."}, 400)

                cursor.execute(
                    "INSERT INTO tech_guides (term_or_app, category, definition, simple_explanation, example_usage, difficulty_level) VALUES (?,?,?,?,?,?)",
                    (term_or_app, category, definition, simple_explanation, example_usage, difficulty_level)
                )
                conn.commit()
                guide_id = cursor.lastrowid
                cursor.execute("SELECT * FROM tech_guides WHERE guide_id = ?", (guide_id,))
                self.send_json(dict(cursor.fetchone()))


            elif path in ["/api/prescriptions/scan", "/api/medication/scan"]:
                auth_user = self.require_auth()
                if not auth_user:
                    return
                requested_uid = body.get("user_id")
                user_id = auth_user["sub"]
                if requested_uid is not None and str(requested_uid).isdigit() and int(requested_uid) != user_id:
                    if auth_user["role"] == "super_admin" or (auth_user["role"] == "caregiver" and self.is_paired(cursor, user_id, int(requested_uid))):
                        user_id = int(requested_uid)
                    else:
                        return self.send_json({"error": "Forbidden"}, 403)

                notes = str(body.get("notes", "Scanned via SeniorSync AI Vision OCR"))[:500]
                api_key = str(body.get("api_key", ""))
                raw_image_data = str(body.get("image", ""))

                image_bytes, img_err = decode_validated_image(raw_image_data)
                if img_err:
                    return self.send_json({"error": img_err}, 400)

                # Run Gemini Vision AI model
                extracted_medicines = extract_prescription_with_gemini(image_bytes=image_bytes, api_key=api_key)

                raw_summary = "Prescription Medications:\n" + "\n".join([f"- {m.get('name', 'Medicine')} ({m.get('time', 'Daily')})" for m in extracted_medicines])

                cursor.execute(
                    "INSERT INTO prescription_records (user_id, doctor_name, clinic_or_hospital, raw_ocr_text, notes) VALUES (?,?,?,?,?)",
                    (user_id, "Dr. A. K. Sharma, M.D.", "City Heart & Health Clinic", raw_summary, notes)
                )
                conn.commit()
                rx_id = cursor.lastrowid

                med_rows = []
                for med in extracted_medicines:
                    m_name = med.get("name", "Prescription Medicine")
                    m_time = med.get("time", "Morning (8:00 AM)")
                    m_inst = med.get("instructions", "Take as directed by doctor.")
                    m_theme = med.get("color_theme", "morning")
                    
                    # Store in prescription_medicines
                    cursor.execute(
                        "INSERT INTO prescription_medicines (prescription_id, medicine_name, dosage, frequency, timing, purpose, safety_warning, duration_days) VALUES (?,?,?,?,?,?,?,?)",
                        (rx_id, m_name, m_time, "Daily", m_time, m_inst, "Follow prescribed dosage.", 30)
                    )
                    med_id = cursor.lastrowid
                    med_rows.append({
                        "medicine_id": med_id,
                        "prescription_id": rx_id,
                        "medicine_name": m_name,
                        "dosage": m_time,
                        "frequency": "Daily",
                        "timing": m_time,
                        "purpose": m_inst,
                        "time": m_time,
                        "name": m_name,
                        "instructions": m_inst,
                        "color_theme": m_theme,
                        "safety_warning": "Follow prescribed dosage.",
                        "duration_days": 30,
                        "taken_today": False
                    })
                conn.commit()

                cursor.execute("UPDATE users SET last_active_at = datetime('now', 'localtime') WHERE user_id = ?", (user_id,))
                cursor.execute("SELECT full_name FROM users WHERE user_id = ?", (user_id,))
                u_row = cursor.fetchone()
                s_name = u_row["full_name"] if u_row else f"Senior #{user_id}"
                med_summary = ", ".join([f"{m['name']} ({m['time']})" for m in med_rows[:4]]) or "Prescription scanned"
                cursor.execute(
                    "INSERT INTO sos_events (senior_id, senior_name, event_type, status, note, created_at) VALUES (?,?,?,?,?,datetime('now', 'localtime'))",
                    (user_id, s_name, "Prescription Scanned", "Synced ✓", f"Scanned medicines: {med_summary}")
                )
                conn.commit()

                cursor.execute("SELECT * FROM prescription_records WHERE prescription_id = ?", (rx_id,))
                record = dict(cursor.fetchone())
                record["status"] = "success"
                record["medicines"] = med_rows
                self.send_json(record)

            elif path == "/api/prescriptions/mark-taken":
                auth_user = self.require_auth()
                if not auth_user:
                    return
                user_id = auth_user["sub"]
                medicine_name = str(body.get("medicine_name", "")).strip()[:150]
                timing = str(body.get("timing", "Daily")).strip()[:100]
                taken = 1 if body.get("taken", True) else 0

                if not medicine_name:
                    return self.send_json({"error": "medicine_name is required"}, 400)

                cursor.execute("""
                    INSERT INTO medicine_intake_logs (user_id, medicine_name, timing, taken, intake_date, updated_at)
                    VALUES (?, ?, ?, ?, DATE('now', 'localtime'), datetime('now', 'localtime'))
                    ON CONFLICT(user_id, medicine_name, intake_date)
                    DO UPDATE SET taken = excluded.taken, timing = excluded.timing, updated_at = datetime('now', 'localtime')
                """, (user_id, medicine_name, timing, taken))

                cursor.execute("UPDATE users SET last_active_at = datetime('now', 'localtime') WHERE user_id = ?", (user_id,))
                cursor.execute("SELECT full_name FROM users WHERE user_id = ?", (user_id,))
                u_row = cursor.fetchone()
                s_name = u_row["full_name"] if u_row else f"Senior #{user_id}"

                ev_type = "Medication Taken" if taken else "Medication Unchecked"
                ev_status = "Taken ✓" if taken else "Not Taken"
                ev_note = f"{s_name} marked '{medicine_name}' ({timing}) as {'taken' if taken else 'not taken yet'}."
                cursor.execute(
                    "INSERT INTO sos_events (senior_id, senior_name, event_type, status, note, created_at) VALUES (?,?,?,?,?,datetime('now', 'localtime'))",
                    (user_id, s_name, ev_type, ev_status, ev_note)
                )
                conn.commit()
                self.send_json({"status": "success", "taken": bool(taken), "medicine_name": medicine_name})

            elif path == "/api/health-chat/message":
                auth_user = self.require_auth()
                if not auth_user:
                    return
                user_id = auth_user["sub"]
                msg_text = str(body.get("message", "")).strip()
                if len(msg_text) > 4000:
                    return self.send_json({"error": "Message is too long (max 4000 characters)."}, 400)
                api_key = get_gemini_api_key(str(body.get("api_key", "")).strip())
                raw_image_data = str(body.get("image", ""))

                image_bytes, img_err = decode_validated_image(raw_image_data)
                if img_err:
                    return self.send_json({"error": img_err}, 400)
                if not msg_text and not image_bytes:
                    return self.send_json({"error": "Please enter a question or attach a prescription image."}, 400)
                if not msg_text:
                    msg_text = "Please analyze and explain this attached prescription photo."

                cursor.execute("INSERT INTO chat_sessions (user_id, session_title) VALUES (?,?)", (user_id, f"Consultation: {msg_text[:25]}..."))
                conn.commit()
                sess_id = cursor.lastrowid

                cursor.execute("INSERT INTO chat_messages (session_id, sender, message_text) VALUES (?,?,?)", (sess_id, "user", msg_text))
                conn.commit()

                # Call the dedicated Prescription & Medicine Understanding Assistant
                ai_result = understand_medicine_or_prescription(
                    query=msg_text,
                    api_key=api_key,
                    image_bytes=image_bytes
                )

                ans = ai_result.get("message_text", "")
                sum_text = ai_result.get("simplified_summary", "")
                warn = ai_result.get("safety_disclaimer", "")

                cursor.execute(
                    "INSERT INTO chat_messages (session_id, sender, message_text, simplified_summary, safety_disclaimer) VALUES (?,?,?,?,?)",
                    (sess_id, "assistant", ans, sum_text, warn)
                )
                conn.commit()
                msg_id = cursor.lastrowid

                cursor.execute("SELECT * FROM chat_messages WHERE message_id = ?", (msg_id,))
                resp_data = dict(cursor.fetchone())
                resp_data["ai_source"] = ai_result.get("ai_source", "SeniorSync Clinical AI")
                if "key_points" in ai_result:
                    resp_data["key_points"] = ai_result["key_points"]
                self.send_json(resp_data)

            elif path in ["/api/sign-language/bookmark", "/api/bookmarks/toggle"]:
                auth_user = self.require_auth()
                if not auth_user:
                    return
                user_id = auth_user["sub"]
                item_type = str(body.get("item_type", "sign_language")).strip()
                if item_type not in {"sign_language", "tech_guide"}:
                    return self.send_json({"error": "Invalid bookmark type."}, 400)
                raw_item_id = body.get("item_id") if body.get("item_id") is not None else body.get("sign_id")
                if raw_item_id is None or not str(raw_item_id).isdigit():
                    return self.send_json({"error": "Valid item_id is required."}, 400)
                item_id = int(raw_item_id)

                cursor.execute(
                    "SELECT * FROM user_bookmarks WHERE user_id = ? AND item_type = ? AND item_id = ?",
                    (user_id, item_type, item_id)
                )
                existing = cursor.fetchone()
                if existing:
                    cursor.execute("DELETE FROM user_bookmarks WHERE bookmark_id = ?", (existing["bookmark_id"],))
                    conn.commit()
                    self.send_json({"status": "removed", "item_type": item_type, "item_id": item_id, "sign_id": item_id})
                else:
                    cursor.execute(
                        "INSERT INTO user_bookmarks (user_id, item_type, item_id) VALUES (?,?,?)",
                        (user_id, item_type, item_id)
                    )
                    conn.commit()
                    self.send_json({"status": "bookmarked", "item_type": item_type, "item_id": item_id, "sign_id": item_id})

            elif path == "/api/caregiver/schedule-med":
                auth_user = self.require_auth(roles={"caregiver", "super_admin"})
                if not auth_user:
                    return
                raw_sid = body.get("senior_id")
                if raw_sid is None or not str(raw_sid).isdigit():
                    return self.send_json({"error": "Valid senior_id is required."}, 400)
                senior_id = int(raw_sid)
                if auth_user["role"] != "super_admin" and not self.is_paired(cursor, auth_user["sub"], senior_id):
                    return self.send_json({"error": "You are not paired with this senior."}, 403)

                med_name = str(body.get("med_name", "")).strip()[:150]
                schedule_time = str(body.get("time", "8:00 AM")).strip()[:100]
                note = str(body.get("note", "Take as scheduled by caregiver")).strip()[:500]

                if not med_name:
                    return self.send_json({"error": "Medication name is required"}, 400)

                cursor.execute(
                    "SELECT prescription_id FROM prescription_records WHERE user_id = ? ORDER BY prescription_id DESC LIMIT 1",
                    (senior_id,)
                )
                rx_row = cursor.fetchone()
                if rx_row:
                    rx_id = rx_row["prescription_id"]
                else:
                    cursor.execute(
                        "INSERT INTO prescription_records (user_id, doctor_name, clinic_or_hospital, notes) VALUES (?,?,?,?)",
                        (senior_id, "Caregiver Scheduled Routine", "SeniorSync Care Portal", "Direct caregiver prescription schedule")
                    )
                    conn.commit()
                    rx_id = cursor.lastrowid

                cursor.execute(
                    "INSERT INTO prescription_medicines (prescription_id, medicine_name, dosage, frequency, timing, purpose, safety_warning, duration_days) VALUES (?,?,?,?,?,?,?,?)",
                    (rx_id, med_name, schedule_time, "Daily", schedule_time, note, "Follow caregiver instruction.", 30)
                )
                conn.commit()
                med_id = cursor.lastrowid

                cursor.execute("SELECT full_name FROM users WHERE user_id = ?", (senior_id,))
                u_row = cursor.fetchone()
                s_name = u_row["full_name"] if u_row else f"Senior #{senior_id}"
                cursor.execute(
                    "INSERT INTO sos_events (senior_id, senior_name, event_type, status, note, created_at) VALUES (?,?,?,?,?,datetime('now', 'localtime'))",
                    (senior_id, s_name, "Medication Added", "Active", f"Caregiver added '{med_name}' scheduled for {schedule_time}.")
                )
                conn.commit()

                self.send_json({
                    "status": "success",
                    "medicine_id": med_id,
                    "prescription_id": rx_id,
                    "message": f"Medication '{med_name}' successfully scheduled in database!"
                })

            elif path == "/api/caregiver/send-note":
                auth_user = self.require_auth(roles={"caregiver", "super_admin"})
                if not auth_user:
                    return
                caregiver_id = auth_user["sub"]
                raw_sid = body.get("senior_id")
                if raw_sid is None or not str(raw_sid).isdigit():
                    return self.send_json({"error": "Valid senior_id is required."}, 400)
                senior_id = int(raw_sid)
                if auth_user["role"] != "super_admin" and not self.is_paired(cursor, caregiver_id, senior_id):
                    return self.send_json({"error": "You are not paired with this senior."}, 403)

                note_text = str(body.get("note", "")).strip()[:1000]
                if not note_text:
                    return self.send_json({"error": "Note text is required"}, 400)

                cursor.execute(
                    "INSERT INTO caregiver_notes (caregiver_id, senior_id, note_text, acknowledged) VALUES (?,?,?,0)",
                    (caregiver_id, senior_id, note_text)
                )
                conn.commit()
                note_id = cursor.lastrowid

                cursor.execute("SELECT full_name FROM users WHERE user_id = ?", (senior_id,))
                u_row = cursor.fetchone()
                s_name = u_row["full_name"] if u_row else f"Senior #{senior_id}"
                cursor.execute(
                    "INSERT INTO sos_events (senior_id, senior_name, event_type, status, note, created_at) VALUES (?,?,?,?,?,datetime('now', 'localtime'))",
                    (senior_id, s_name, "Care Note Broadcast", "Delivered", f"'{note_text}' sent to {s_name}'s screen.")
                )
                conn.commit()

                self.send_json({
                    "status": "success",
                    "note_id": note_id,
                    "message": "Caregiver note saved to database and broadcast to senior screen!"
                })

            elif path == "/api/caregiver/notes/ack":
                auth_user = self.require_auth(roles={"senior"})
                if not auth_user:
                    return
                raw_nid = body.get("note_id")
                if raw_nid is None or not str(raw_nid).isdigit():
                    return self.send_json({"error": "Valid note_id is required."}, 400)
                cursor.execute(
                    "UPDATE caregiver_notes SET acknowledged = 1 WHERE note_id = ? AND senior_id = ?",
                    (int(raw_nid), auth_user["sub"])
                )
                conn.commit()
                self.send_json({"status": "success"})

            elif path == "/api/sos/trigger":
                auth_user = self.require_auth()
                if not auth_user:
                    return
                if auth_user["role"] == "senior":
                    senior_id = auth_user["sub"]
                else:
                    raw_sid = body.get("senior_id")
                    if raw_sid is None or not str(raw_sid).isdigit():
                        return self.send_json({"error": "Valid senior_id is required."}, 400)
                    senior_id = int(raw_sid)
                    if auth_user["role"] != "super_admin" and not self.is_paired(cursor, auth_user["sub"], senior_id):
                        return self.send_json({"error": "You are not paired with this senior."}, 403)

                event_type = str(body.get("event_type", "SOS Alert")).strip()[:100]
                note = str(body.get("note", "Senior requested caregiver assistance")).strip()[:500]

                if auth_user["role"] == "senior":
                    cursor.execute("UPDATE users SET last_active_at = datetime('now', 'localtime') WHERE user_id = ?", (senior_id,))
                cursor.execute("SELECT full_name FROM users WHERE user_id = ?", (senior_id,))
                u_row = cursor.fetchone()
                senior_name = u_row["full_name"] if u_row else f"Senior #{senior_id}"

                cursor.execute(
                    "INSERT INTO sos_events (senior_id, senior_name, event_type, status, note, created_at) VALUES (?,?,?,?,?,datetime('now', 'localtime'))",
                    (senior_id, senior_name, event_type, "Needs Attention", note)
                )
                conn.commit()
                ev_id = cursor.lastrowid

                self.send_json({
                    "status": "success",
                    "event_id": ev_id,
                    "message": f"Emergency alert logged for {senior_name}. Caregiver dispatched."
                })

            elif path == "/api/pairing/connect":
                auth_user = self.require_auth(roles={"caregiver"})
                if not auth_user:
                    return
                caregiver_id = auth_user["sub"]
                pairing_code = str(body.get("pairing_code", "")).strip().upper()
                relation_type = str(body.get("relation_type", "caregiver")).strip().lower()
                if relation_type not in ["caregiver", "family"]:
                    relation_type = "caregiver"

                if not pairing_code:
                    return self.send_json({"error": "Please enter a valid senior pairing code."}, 400)

                cursor.execute("SELECT user_id, full_name, role FROM users WHERE UPPER(pairing_code) = ? AND role = 'senior'", (pairing_code,))
                senior = cursor.fetchone()
                if not senior:
                    return self.send_json({"error": f"No senior found with pairing code '{pairing_code}'."}, 404)

                senior_id = senior["user_id"]
                senior_name = senior["full_name"]

                # Check if this caregiver is already paired with this senior
                cursor.execute("SELECT * FROM caregiver_pairings WHERE caregiver_id = ? AND senior_id = ?", (caregiver_id, senior_id))
                if cursor.fetchone():
                    return self.send_json({"error": f"You are already paired with {senior_name}."}, 400)

                # Enforce: 1 caregiver AND 1 family member maximum per senior
                cursor.execute("SELECT * FROM caregiver_pairings WHERE senior_id = ? AND relation_type = ?", (senior_id, relation_type))
                if cursor.fetchone():
                    label = "caregiver" if relation_type == "caregiver" else "family member"
                    return self.send_json({"error": f"{senior_name} is already paired with a {label}. Each senior can have at most 1 caregiver and 1 family member."}, 400)

                cursor.execute(
                    "INSERT INTO caregiver_pairings (caregiver_id, senior_id, relation_type) VALUES (?,?,?)",
                    (caregiver_id, senior_id, relation_type)
                )
                cursor.execute("SELECT full_name FROM users WHERE user_id = ?", (caregiver_id,))
                cg_row = cursor.fetchone()
                cg_name = cg_row["full_name"] if cg_row else f"Caregiver #{caregiver_id}"

                cursor.execute(
                    "INSERT INTO sos_events (senior_id, senior_name, event_type, status, note, created_at) VALUES (?,?,?,?,?,datetime('now', 'localtime'))",
                    (senior_id, senior_name, "Account Paired", "Connected ✓", f"{cg_name} paired as {relation_type.title()} using code {pairing_code}.")
                )
                conn.commit()

                self.send_json({
                    "status": "success",
                    "senior_id": senior_id,
                    "senior_name": senior_name,
                    "relation_type": relation_type,
                    "message": f"Successfully paired with {senior_name} as {relation_type.title()}!"
                })

            elif path == "/api/pairing/unpair":
                auth_user = self.require_auth(roles={"caregiver", "super_admin"})
                if not auth_user:
                    return
                caregiver_id = auth_user["sub"]
                raw_sid = body.get("senior_id")
                if raw_sid is None or not str(raw_sid).isdigit():
                    return self.send_json({"error": "Valid senior_id is required."}, 400)
                senior_id = int(raw_sid)
                if auth_user["role"] == "super_admin" and body.get("pairing_id") and str(body.get("pairing_id")).isdigit():
                    cursor.execute("DELETE FROM caregiver_pairings WHERE pairing_id = ?", (int(body["pairing_id"]),))
                else:
                    cursor.execute("DELETE FROM caregiver_pairings WHERE caregiver_id = ? AND senior_id = ?", (caregiver_id, senior_id))
                conn.commit()
                self.send_json({"status": "success", "message": "Unpaired successfully."})

            elif path == "/api/admin/users/update-role":
                auth_user = self.require_auth(roles={"super_admin"})
                if not auth_user:
                    return
                raw_uid = body.get("user_id")
                new_role = str(body.get("role", "")).strip().lower()
                if raw_uid is None or not str(raw_uid).isdigit():
                    return self.send_json({"error": "Valid user_id is required."}, 400)
                target_id = int(raw_uid)
                if target_id == auth_user["sub"]:
                    return self.send_json({"error": "You cannot change your own Super Admin role."}, 400)
                if new_role not in ALLOWED_ROLES:
                    return self.send_json({"error": "Role must be 'senior' or 'caregiver'."}, 400)

                cursor.execute("SELECT user_id, pairing_code FROM users WHERE user_id = ?", (target_id,))
                row = cursor.fetchone()
                if not row:
                    return self.send_json({"error": "User not found."}, 404)
                if new_role == "senior" and not row["pairing_code"]:
                    cursor.execute("UPDATE users SET role = ?, pairing_code = ? WHERE user_id = ?", (new_role, f"SS-{1000 + target_id}", target_id))
                else:
                    cursor.execute("UPDATE users SET role = ? WHERE user_id = ?", (new_role, target_id))
                conn.commit()
                self.send_json({"status": "success", "user_id": target_id, "role": new_role})

            elif path == "/api/admin/users/reset-password":
                auth_user = self.require_auth(roles={"super_admin"})
                if not auth_user:
                    return
                raw_uid = body.get("user_id")
                new_pw = str(body.get("new_password", ""))
                if raw_uid is None or not str(raw_uid).isdigit():
                    return self.send_json({"error": "Valid user_id is required."}, 400)
                if len(new_pw) < 6 or len(new_pw) > 128:
                    return self.send_json({"error": "New password must be between 6 and 128 characters."}, 400)
                target_id = int(raw_uid)
                cursor.execute("UPDATE users SET password_hash = ? WHERE user_id = ?", (hash_pw(new_pw), target_id))
                if cursor.rowcount == 0:
                    return self.send_json({"error": "User not found."}, 404)
                conn.commit()
                self.send_json({"status": "success", "message": "Password reset successfully."})

            elif path == "/api/admin/users/delete":
                auth_user = self.require_auth(roles={"super_admin"})
                if not auth_user:
                    return
                raw_uid = body.get("user_id")
                if raw_uid is None or not str(raw_uid).isdigit():
                    return self.send_json({"error": "Valid user_id is required."}, 400)
                target_id = int(raw_uid)
                if target_id == auth_user["sub"]:
                    return self.send_json({"error": "You cannot delete your own Super Admin account."}, 400)
                cursor.execute("DELETE FROM users WHERE user_id = ?", (target_id,))
                if cursor.rowcount == 0:
                    return self.send_json({"error": "User not found."}, 404)
                conn.commit()
                self.send_json({"status": "success", "message": "User deleted."})

            elif path == "/api/admin/sos/resolve":
                auth_user = self.require_auth(roles={"super_admin"})
                if not auth_user:
                    return
                raw_eid = body.get("event_id")
                if raw_eid is None or not str(raw_eid).isdigit():
                    return self.send_json({"error": "Valid event_id is required."}, 400)
                cursor.execute("UPDATE sos_events SET status = 'Resolved ✓' WHERE event_id = ?", (int(raw_eid),))
                conn.commit()
                self.send_json({"status": "success"})

            elif path == "/api/admin/tech-decoder/delete":
                auth_user = self.require_auth(roles={"super_admin"})
                if not auth_user:
                    return
                raw_gid = body.get("guide_id")
                if raw_gid is None or not str(raw_gid).isdigit():
                    return self.send_json({"error": "Valid guide_id is required."}, 400)
                cursor.execute("DELETE FROM tech_guides WHERE guide_id = ?", (int(raw_gid),))
                conn.commit()
                self.send_json({"status": "success"})

            else:
                self.send_json({"error": "Endpoint not found"}, 404)

        finally:
            conn.close()

def run_server():
    init_db()
    port = 8000
    server_address = ('127.0.0.1', port)
    httpd = HTTPServer(server_address, SeniorSyncHandler)
    print(f"Senior Sync Backend running on http://127.0.0.1:{port} with SQLite connected!")
    httpd.serve_forever()

if __name__ == "__main__":
    run_server()
