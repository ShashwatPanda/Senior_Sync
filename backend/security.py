import base64
import hashlib
import hmac
import io
import json
import os
import re
import secrets
import threading
import time
from collections import defaultdict
from typing import Any, Dict, Optional, Tuple

try:
    from dotenv import load_dotenv
except ImportError:
    load_dotenv = None

try:
    from PIL import Image
except ImportError:
    Image = None

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))

# Load .env from project root if present
ENV_PATH = os.path.join(BASE_DIR, ".env")


def _load_env_file(override: bool = False) -> None:
    if not os.path.isfile(ENV_PATH):
        return
    if load_dotenv:
        load_dotenv(ENV_PATH, override=override)
        return
    try:
        with open(ENV_PATH, "r", encoding="utf-8") as f:
            for line in f:
                s = line.strip()
                if not s or s.startswith("#") or "=" not in s:
                    continue
                k, v = s.split("=", 1)
                k = k.strip()
                v = v.strip().strip('"').strip("'")
                if k and (override or k not in os.environ):
                    os.environ[k] = v
    except OSError:
        pass


_load_env_file(override=False)

SECRET_FILE = os.path.join(BACKEND_DIR, ".secret_key")


def _load_or_create_secret() -> bytes:
    env_secret = os.environ.get("SENIORSYNC_SECRET_KEY", "").strip()
    if env_secret:
        return env_secret.encode("utf-8")
    if os.path.isfile(SECRET_FILE):
        with open(SECRET_FILE, "r", encoding="utf-8") as f:
            key = f.read().strip()
            if len(key) >= 32:
                return key.encode("utf-8")
    key = secrets.token_hex(32)
    with open(SECRET_FILE, "w", encoding="utf-8") as f:
        f.write(key)
    return key.encode("utf-8")


SECRET_KEY = _load_or_create_secret()

PBKDF2_ITERATIONS = 260_000
ALLOWED_ROLES = {"senior", "caregiver"}
ALL_USER_ROLES = {"senior", "caregiver", "super_admin"}
ALLOWED_MEDIA_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".svg", ".webp"}
MAX_UPLOAD_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_JSON_BODY_BYTES = 15 * 1024 * 1024     # 15 MB (accommodates 10 MB base64)
EMAIL_REGEX = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")


def get_gemini_api_key(override_key: str = "") -> str:
    """Return user-supplied or environment Gemini API key; reloads .env so edits apply immediately."""
    _load_env_file(override=True)
    raw = override_key or os.environ.get("GEMINI_API_KEY", "")
    return raw.strip().strip('"').strip("'")


def get_super_admin_config() -> Tuple[str, str]:
    _load_env_file(override=True)
    email = os.environ.get("SUPER_ADMIN_EMAIL", "superadmin@seniorsync.org").strip().lower()
    password = os.environ.get("SUPER_ADMIN_PASSWORD", "").strip()
    return email, password


def get_allowed_origins() -> list:
    raw = os.environ.get(
        "ALLOWED_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173",
    )
    return [o.strip() for o in raw.split(",") if o.strip()]


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> Tuple[bool, bool]:
    """Verify password against stored hash. Returns (is_valid, needs_rehash)."""
    if not stored_hash or not isinstance(password, str):
        return False, False

    if stored_hash.startswith("pbkdf2_sha256$"):
        parts = stored_hash.split("$")
        if len(parts) != 4:
            return False, False
        try:
            iterations = int(parts[1])
            salt = bytes.fromhex(parts[2])
            expected_dk = bytes.fromhex(parts[3])
        except ValueError:
            return False, False
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
        return hmac.compare_digest(dk, expected_dk), iterations < PBKDF2_ITERATIONS

    # Legacy 64-char unsalted SHA-256 fallback (auto-upgraded on successful login)
    if len(stored_hash) == 64:
        legacy_dk = hashlib.sha256(password.encode("utf-8")).hexdigest()
        return hmac.compare_digest(legacy_dk, stored_hash), True

    return False, False


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def create_auth_token(user_id: int, role: str, email: str, ttl_seconds: int = 86400) -> str:
    payload = {
        "sub": int(user_id),
        "role": role,
        "email": email,
        "iat": int(time.time()),
        "exp": int(time.time()) + ttl_seconds,
    }
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = hmac.new(SECRET_KEY, payload_b64.encode("ascii"), hashlib.sha256).digest()
    return f"{payload_b64}.{_b64url_encode(sig)}"


def verify_auth_token(token: str) -> Optional[Dict[str, Any]]:
    if not token or "." not in token:
        return None
    try:
        payload_b64, sig_b64 = token.split(".", 1)
        expected_sig = hmac.new(SECRET_KEY, payload_b64.encode("ascii"), hashlib.sha256).digest()
        actual_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(expected_sig, actual_sig):
            return None
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def is_valid_email(email: str) -> bool:
    return bool(email and len(email) <= 150 and EMAIL_REGEX.match(email))


def safe_media_path(media_dir: str, raw_filename: str) -> Optional[str]:
    """Prevent directory traversal and restrict to safe image extensions."""
    if not raw_filename or "\x00" in raw_filename:
        return None
    cleaned = raw_filename.lstrip("/\\")
    if not cleaned:
        return None
    real_media_dir = os.path.realpath(media_dir)
    candidate = os.path.realpath(os.path.join(real_media_dir, cleaned))
    if not candidate.startswith(real_media_dir + os.sep):
        return None
    _, ext = os.path.splitext(candidate)
    if ext.lower() not in ALLOWED_MEDIA_EXTENSIONS:
        return None
    if not os.path.isfile(candidate):
        return None
    return candidate


def decode_validated_image(raw_data: str) -> Tuple[Optional[bytes], Optional[str]]:
    """Decode base64 image safely, enforce 10 MB limit, and verify image headers."""
    if not raw_data:
        return None, None
    payload = raw_data.split(",", 1)[1] if "," in raw_data else raw_data
    if len(payload) > (MAX_UPLOAD_IMAGE_BYTES * 4 // 3) + 1024:
        return None, "Image file exceeds the 10 MB maximum size limit."
    try:
        image_bytes = base64.b64decode(payload, validate=True)
    except Exception:
        return None, "Invalid image encoding. Please upload a valid PNG or JPG image."

    if len(image_bytes) > MAX_UPLOAD_IMAGE_BYTES:
        return None, "Image file exceeds the 10 MB maximum size limit."

    if Image:
        try:
            with Image.open(io.BytesIO(image_bytes)) as img:
                img.verify()
        except Exception:
            return None, "Uploaded file is not a valid image (PNG, JPG, JPEG, WEBP)."

    return image_bytes, None


class RateLimiter:
    """Thread-safe sliding-window rate limiter per client IP + route group."""

    def __init__(self, max_requests: int = 20, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: Dict[str, list] = defaultdict(list)
        self._lock = threading.Lock()

    def allow(self, key: str) -> bool:
        now = time.time()
        cutoff = now - self.window_seconds
        with self._lock:
            recent = [t for t in self._hits[key] if t > cutoff]
            if len(recent) >= self.max_requests:
                self._hits[key] = recent
                return False
            recent.append(now)
            self._hits[key] = recent
            return True
