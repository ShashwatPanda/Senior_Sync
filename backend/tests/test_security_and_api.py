import base64
import hashlib
import io
import json
import os
import sqlite3
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import HTTPServer

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

import security
import server
from PIL import Image


class SecurityAndApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp_dir = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        cls.orig_db_path = server.DB_PATH
        cls._had_sa_pw = "SUPER_ADMIN_PASSWORD" in os.environ
        cls._orig_sa_pw = os.environ.get("SUPER_ADMIN_PASSWORD")
        if not os.environ.get("SUPER_ADMIN_PASSWORD"):
            os.environ["SUPER_ADMIN_EMAIL"] = "superadmin@seniorsync.org"
            os.environ["SUPER_ADMIN_PASSWORD"] = "TestSuperAdmin!123"
        server.DB_PATH = os.path.join(cls.tmp_dir.name, "test_seniorsync.db")
        server.init_db()

        cls.httpd = HTTPServer(("127.0.0.1", 0), server.SeniorSyncHandler)
        cls.port = cls.httpd.server_address[1]
        cls.base_url = f"http://127.0.0.1:{cls.port}"
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()
        server.DB_PATH = cls.orig_db_path
        if cls._had_sa_pw:
            os.environ["SUPER_ADMIN_PASSWORD"] = cls._orig_sa_pw
        else:
            os.environ.pop("SUPER_ADMIN_PASSWORD", None)
        cls.tmp_dir.cleanup()

    def _req(self, path, method="GET", data=None, token=None, origin=None):
        url = f"{self.base_url}{path}"
        headers = {}
        if origin:
            headers["Origin"] = origin
        if token:
            headers["Authorization"] = f"Bearer {token}"
        body = None
        if data is not None:
            body = json.dumps(data).encode("utf-8")
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(url, data=body, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=5) as resp:
                raw = resp.read()
                ct = resp.headers.get("Content-Type", "")
                parsed = json.loads(raw.decode("utf-8")) if "application/json" in ct else raw
                return resp.status, dict(resp.headers), parsed
        except urllib.error.HTTPError as e:
            raw = e.read()
            try:
                parsed = json.loads(raw.decode("utf-8"))
            except Exception:
                parsed = raw
            return e.code, dict(e.headers), parsed

    def test_01_password_hashing_and_legacy_upgrade(self):
        pw = "StrongPass!99"
        h1 = security.hash_password(pw)
        h2 = security.hash_password(pw)
        self.assertTrue(h1.startswith("pbkdf2_sha256$"))
        self.assertNotEqual(h1, h2)  # random salt
        ok, rehash = security.verify_password(pw, h1)
        self.assertTrue(ok)
        self.assertFalse(rehash)

        # Legacy SHA-256 verification flags rehash=True
        legacy = hashlib.sha256(b"senior123").hexdigest()
        ok_leg, rehash_leg = security.verify_password("senior123", legacy)
        self.assertTrue(ok_leg)
        self.assertTrue(rehash_leg)

        # Login upgrades legacy hash in DB
        conn = sqlite3.connect(server.DB_PATH)
        conn.execute("UPDATE users SET password_hash = ? WHERE email = 'robert@seniorsync.org'", (legacy,))
        conn.commit()
        conn.close()

        status, _, body = self._req("/api/auth/login", "POST", {"email": "robert@seniorsync.org", "password": "senior123"})
        self.assertEqual(status, 200)
        self.assertIn("token", body)

        conn = sqlite3.connect(server.DB_PATH)
        upgraded = conn.execute("SELECT password_hash FROM users WHERE email = 'robert@seniorsync.org'").fetchone()[0]
        conn.close()
        self.assertTrue(upgraded.startswith("pbkdf2_sha256$"))

    def test_02_no_hardcoded_gemini_key(self):
        self.assertFalse(hasattr(server, "DEFAULT_GEMINI_API_KEY"))
        from services import medicine_assistant
        self.assertFalse(hasattr(medicine_assistant, "DEFAULT_GEMINI_API_KEY"))

    def test_03_unauthenticated_access_blocked(self):
        for path in ["/api/prescriptions/user/1", "/api/caregiver/seniors", "/api/caregiver/notes", "/api/bookmarks"]:
            status, _, _ = self._req(path)
            self.assertEqual(status, 401, f"Expected 401 on {path}, got {status}")

        status, _, _ = self._req("/api/sos/trigger", "POST", {"senior_id": 1})
        self.assertEqual(status, 401)

    def test_04_registration_validation_and_rbac_idor(self):
        # Reject invalid role
        status, _, _ = self._req("/api/auth/register", "POST", {
            "full_name": "Evil Admin",
            "email": "admin@example.com",
            "password": "password123",
            "role": "admin"
        })
        self.assertEqual(status, 400)

        # Register senior & caregiver
        s_status, _, senior = self._req("/api/auth/register", "POST", {
            "full_name": "Test Senior",
            "email": "tsenior@example.com",
            "password": "password123",
            "role": "senior"
        })
        self.assertEqual(s_status, 200)
        senior_token = senior["token"]

        c_status, _, cg = self._req("/api/auth/register", "POST", {
            "full_name": "Test Caregiver",
            "email": "tcg@example.com",
            "password": "password123",
            "role": "caregiver"
        })
        self.assertEqual(c_status, 200)
        cg_token = cg["token"]

        # Senior cannot access caregiver endpoints
        st, _, _ = self._req("/api/caregiver/seniors", token=senior_token)
        self.assertEqual(st, 403)

        # Senior cannot read another user's prescriptions (IDOR)
        st, _, _ = self._req("/api/prescriptions/user/1", token=senior_token)
        self.assertEqual(st, 403)

        # Unpaired caregiver cannot send note or schedule med for senior
        st, _, _ = self._req("/api/caregiver/send-note", "POST", {
            "senior_id": senior["user_id"], "note": "Drink water"
        }, token=cg_token)
        self.assertEqual(st, 403)

        # Pair caregiver with senior using pairing code
        st, _, _ = self._req("/api/pairing/connect", "POST", {
            "pairing_code": senior["pairing_code"],
            "relation_type": "caregiver"
        }, token=cg_token)
        self.assertEqual(st, 200)

        # Now paired caregiver can send note and senior receives + acks it
        st, _, note_res = self._req("/api/caregiver/send-note", "POST", {
            "senior_id": senior["user_id"], "note": "Remember your evening walk!"
        }, token=cg_token)
        self.assertEqual(st, 200)

        st, _, senior_notes = self._req("/api/caregiver/notes", token=senior_token)
        self.assertEqual(st, 200)
        self.assertEqual(len(senior_notes), 1)
        self.assertEqual(senior_notes[0]["note_text"], "Remember your evening walk!")

        st, _, _ = self._req("/api/caregiver/notes/ack", "POST", {"note_id": note_res["note_id"]}, token=senior_token)
        self.assertEqual(st, 200)

        st, _, senior_notes_after = self._req("/api/caregiver/notes", token=senior_token)
        self.assertEqual(len(senior_notes_after), 0)

    def test_05_path_traversal_and_cors_and_headers(self):
        # Path traversal attempt
        st, _, _ = self._req("/media/../server.py")
        self.assertEqual(st, 404)
        st, _, _ = self._req("/media/%2e%2e/database/seniorsync.db")
        self.assertEqual(st, 404)

        # Valid media works
        st, headers, _ = self._req("/media/Doctor.jpg", origin="http://localhost:3000")
        self.assertEqual(st, 200)
        self.assertEqual(headers.get("Access-Control-Allow-Origin"), "http://localhost:3000")
        self.assertEqual(headers.get("X-Content-Type-Options"), "nosniff")
        self.assertEqual(headers.get("X-Frame-Options"), "DENY")

        # Disallowed origin does not get Access-Control-Allow-Origin
        st, headers, _ = self._req("/api/status", origin="https://evil.example.com")
        self.assertEqual(st, 200)
        self.assertNotIn("Access-Control-Allow-Origin", headers)

    def test_06_image_validation_and_bookmarks_and_sign_id_stability(self):
        _, _, login_res = self._req("/api/auth/demo-senior-login", "POST")
        token = login_res["token"]

        # Reject invalid image payload
        st, _, _ = self._req("/api/prescriptions/scan", "POST", {
            "image": "data:text/plain;base64," + base64.b64encode(b"not an image").decode()
        }, token=token)
        self.assertEqual(st, 400)

        # Valid tiny PNG succeeds
        buf = io.BytesIO()
        Image.new("RGB", (10, 10), color="white").save(buf, format="PNG")
        valid_b64 = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()
        st, _, scan_res = self._req("/api/prescriptions/scan", "POST", {"image": valid_b64}, token=token)
        self.assertEqual(st, 200)
        self.assertGreater(len(scan_res["medicines"]), 0)

        # Bookmarks toggle + GET
        st, _, _ = self._req("/api/bookmarks/toggle", "POST", {"item_type": "tech_guide", "item_id": 1}, token=token)
        self.assertEqual(st, 200)
        st, _, bms = self._req("/api/bookmarks?item_type=tech_guide", token=token)
        self.assertEqual(st, 200)
        self.assertEqual([b["item_id"] for b in bms], [1])

        # Re-running init_db preserves sign_id values
        conn = sqlite3.connect(server.DB_PATH)
        before_ids = [r[0] for r in conn.execute("SELECT sign_id FROM sign_signs ORDER BY sign_id").fetchall()]
        conn.close()
        server.init_db()
        conn = sqlite3.connect(server.DB_PATH)
        after_ids = [r[0] for r in conn.execute("SELECT sign_id FROM sign_signs ORDER BY sign_id").fetchall()]
        conn.close()
        self.assertEqual(before_ids, after_ids)

    def test_07_super_admin_access_and_rbac(self):
        # Cannot register as super_admin via public registration
        st, _, _ = self._req("/api/auth/register", "POST", {
            "full_name": "Fake SA",
            "email": "fakesa@example.com",
            "password": "password123",
            "role": "super_admin"
        })
        self.assertEqual(st, 400)

        # Demo senior cannot access /api/admin/overview
        _, _, senior_res = self._req("/api/auth/demo-senior-login", "POST")
        st, _, _ = self._req("/api/admin/overview", token=senior_res["token"])
        self.assertEqual(st, 403)

        # Login as seeded Super Admin (from .env)
        sa_email, sa_password = security.get_super_admin_config()
        self.assertTrue(bool(sa_email and sa_password))
        st, _, sa_login = self._req("/api/auth/login", "POST", {"email": sa_email, "password": sa_password})
        self.assertEqual(st, 200)
        self.assertEqual(sa_login["role"], "super_admin")
        sa_token = sa_login["token"]

        # Super Admin sees all overview data, user details, seniors, notes, sos
        st, _, ov = self._req("/api/admin/overview", token=sa_token)
        self.assertEqual(st, 200)
        self.assertIn("users", ov)
        self.assertGreaterEqual(ov["counts"]["total_users"], 3)
        for u in ov["users"]:
            self.assertNotIn("password_hash", u)

        st, _, detail = self._req("/api/admin/user/1", token=sa_token)
        self.assertEqual(st, 200)
        self.assertEqual(detail["user"]["email"], "robert@seniorsync.org")

        st, _, all_seniors = self._req("/api/caregiver/seniors", token=sa_token)
        self.assertEqual(st, 200)
        self.assertGreaterEqual(len(all_seniors), 1)

        st, _, all_notes = self._req("/api/caregiver/notes", token=sa_token)
        self.assertEqual(st, 200)

        # Super Admin can reset another user's password and log in with it
        st, _, reg = self._req("/api/auth/register", "POST", {
            "full_name": "Reset Target",
            "email": "resettarget@example.com",
            "password": "oldpassword1",
            "role": "senior"
        })
        self.assertEqual(st, 200)
        st, _, _ = self._req("/api/admin/users/reset-password", "POST", {
            "user_id": reg["user_id"],
            "new_password": "newpassword99"
        }, token=sa_token)
        self.assertEqual(st, 200)
        st, _, relogin = self._req("/api/auth/login", "POST", {
            "email": "resettarget@example.com",
            "password": "newpassword99"
        })
        self.assertEqual(st, 200)


if __name__ == "__main__":
    unittest.main(verbosity=2)
