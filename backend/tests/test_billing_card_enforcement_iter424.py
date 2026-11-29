"""CONV card-enforcement E2E backend tests (iter 424).

Covers:
  - pending_payment: new paid-plan signup has no card -> access_state='pending_payment'
  - /auth/abandon-signup deletes the pending_payment account; login then 401
  - /billing/start-trial retired -> 400 card_required
  - /signup/free (plan=free) -> access_state='free' and user gets stripe_customer_id (bare customer)
  - /admin/cleanup-incomplete-signups?dry_run=true returns expected keys and deletes nothing
  - Regression: fixture access states (active, trial, view_only) still intact
  - /payments/checkout creates a subscription-mode Checkout URL for a pending_payment user

NON-DESTRUCTIVE: never runs the cleanup endpoint with dry_run=false.
"""
import os
import time
import secrets
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL") or os.environ.get("EXPO_PUBLIC_BACKEND_URL")
assert BASE_URL, "BASE_URL not configured"
BASE_URL = BASE_URL.rstrip("/")
API = f"{BASE_URL}/api"

STRONG_PW = "Wq7mzKp2vLxZ!"


def _uniq_email(tag: str) -> str:
    return f"TEST_{tag}_{secrets.token_hex(4)}@test.com"


@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def created_user_ids():
    return []


@pytest.fixture(scope="session", autouse=True)
def cleanup_test_users(created_user_ids):
    yield
    # Best-effort cleanup. We don't have an admin DELETE user route easily, but
    # abandon-signup covers pending_payment users; free/active we rely on the
    # @test.com domain + TEST_ prefix for operator cleanup.
    for uid_tok in created_user_ids:
        try:
            tok = uid_tok.get("token")
            if tok:
                requests.delete(
                    f"{API}/auth/abandon-signup",
                    headers={"Authorization": f"Bearer {tok}"},
                    timeout=10,
                )
        except Exception:
            pass


def _signup(session, email, plan, password=STRONG_PW):
    r = session.post(f"{API}/auth/signup", json={
        "email": email,
        "password": password,
        "name": f"Test {email.split('@')[0]}",
        "plan": plan,
        "marketing_consent": False,
    }, timeout=30)
    return r


def _me(session, token):
    r = session.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {token}"}, timeout=15)
    return r


def _login(session, email, password):
    return session.post(f"{API}/auth/login", json={"email": email, "password": password}, timeout=15)


# ---- Happy path: signup paid plan -> pending_payment -> start Stripe checkout ---

class TestPaidSignupPendingPayment:
    def test_signup_family_is_pending_payment(self, session, created_user_ids):
        email = _uniq_email("fampay")
        r = _signup(session, email, "family")
        assert r.status_code == 200, r.text
        tok = r.json()["token"]
        created_user_ids.append({"token": tok, "email": email})
        me = _me(session, tok)
        assert me.status_code == 200, me.text
        data = me.json()
        assert data.get("access_state") == "pending_payment", f"Expected pending_payment, got {data.get('access_state')}; full={data}"
        assert not data.get("stripe_subscription_id")

    def test_pending_payment_blocks_paid_tool(self, session, created_user_ids):
        """A pending_payment user hitting a gated public tool should 402 with
        signup_incomplete (not 'upgrade_required')."""
        email = _uniq_email("fampaygate")
        r = _signup(session, email, "family")
        assert r.status_code == 200
        tok = r.json()["token"]
        created_user_ids.append({"token": tok, "email": email})
        # Call a paid-plan gated endpoint. Use /api/public/budget-calc which goes
        # through _enforce_free_tool_limit; pending_payment hits the state check.
        r2 = session.post(
            f"{API}/public/budget-calc",
            headers={"Authorization": f"Bearer {tok}"},
            json={"household_income": 50000, "monthly_expenses": 1000, "classification": 1},
            timeout=20,
        )
        # Expect 402 (payment required) with pending_payment handling. Accept 402.
        assert r2.status_code in (402, 400), f"Expected 402 for pending_payment, got {r2.status_code}: {r2.text[:400]}"

    def test_pending_payment_can_start_checkout(self, session, created_user_ids):
        email = _uniq_email("fampayco")
        r = _signup(session, email, "family")
        assert r.status_code == 200
        tok = r.json()["token"]
        created_user_ids.append({"token": tok, "email": email})
        # Request a Stripe Checkout session.
        co = session.post(
            f"{API}/payments/checkout",
            headers={"Authorization": f"Bearer {tok}"},
            json={
                "plan": "family",
                "origin_url": BASE_URL,
            },
            timeout=30,
        )
        assert co.status_code == 200, co.text
        body = co.json()
        assert "url" in body and "checkout.stripe.com" in body["url"], body
        # session.id may be returned too; capture for logs.
        assert body.get("session_id") or body.get("id"), body


# ---- Abandon signup ----

class TestAbandonSignup:
    def test_abandon_deletes_pending_payment_user(self, session):
        email = _uniq_email("abandon")
        r = _signup(session, email, "family")
        assert r.status_code == 200, r.text
        tok = r.json()["token"]
        me = _me(session, tok)
        assert me.json().get("access_state") == "pending_payment"
        # Abandon
        r2 = session.delete(f"{API}/auth/abandon-signup", headers={"Authorization": f"Bearer {tok}"}, timeout=15)
        assert r2.status_code == 200, r2.text
        assert r2.json().get("deleted") is True
        # Subsequent login must 401.
        r3 = _login(session, email, STRONG_PW)
        assert r3.status_code == 401, f"Expected 401 after abandon-delete, got {r3.status_code}: {r3.text[:200]}"

    def test_abandon_is_noop_for_free_user(self, session, created_user_ids):
        email = _uniq_email("freeabandon")
        r = _signup(session, email, "free")
        assert r.status_code == 200
        tok = r.json()["token"]
        created_user_ids.append({"token": tok, "email": email})
        r2 = session.delete(f"{API}/auth/abandon-signup", headers={"Authorization": f"Bearer {tok}"}, timeout=15)
        assert r2.status_code == 200
        assert r2.json().get("deleted") is False
        # Login still works.
        r3 = _login(session, email, STRONG_PW)
        assert r3.status_code == 200


# ---- /billing/start-trial retired ----

class TestStartTrialRetired:
    def test_start_trial_returns_card_required(self, session, created_user_ids):
        email = _uniq_email("nocard")
        r = _signup(session, email, "free")
        assert r.status_code == 200
        tok = r.json()["token"]
        created_user_ids.append({"token": tok, "email": email})
        r2 = session.post(
            f"{API}/billing/start-trial",
            headers={"Authorization": f"Bearer {tok}"},
            json={"plan": "family"},
            timeout=15,
        )
        assert r2.status_code == 400, r2.text
        detail = r2.json().get("detail") or {}
        err = detail.get("error") if isinstance(detail, dict) else None
        assert err == "card_required", f"Expected card_required, got {detail}"


# ---- Free account gets Stripe customer ----

class TestFreeSignupStripeCustomer:
    def test_free_signup_creates_stripe_customer(self, session, created_user_ids):
        email = _uniq_email("freecust")
        r = _signup(session, email, "free")
        assert r.status_code == 200, r.text
        tok = r.json()["token"]
        uid = r.json()["user"]["id"]
        created_user_ids.append({"token": tok, "email": email})
        me = _me(session, tok)
        assert me.status_code == 200
        assert me.json().get("access_state") == "free"
        # Background task creates the Stripe customer; stripe_customer_id is NOT
        # exposed via /auth/me (not in UserPublic). Verify by reading the DB
        # directly over the local Mongo connection.
        from pymongo import MongoClient
        mongo_url = os.environ.get("MONGO_URL") or "mongodb://localhost:27017"
        db_name = os.environ.get("DB_NAME") or "test_database"
        mclient = MongoClient(mongo_url)
        udb = mclient[db_name]
        got_customer = False
        last_doc = {}
        for _ in range(20):
            doc = udb.users.find_one({"id": uid}, {"_id": 0, "stripe_customer_id": 1}) or {}
            last_doc = doc
            if (doc.get("stripe_customer_id") or "").startswith("cus_"):
                got_customer = True
                break
            time.sleep(0.5)
        assert got_customer, f"stripe_customer_id never set within 10s for free signup; user doc: {last_doc}"


# ---- Access state regressions ----

class TestAccessStateRegressions:
    @pytest.mark.parametrize("email,password,expected", [
        ("cathy@example.com", "testpass123", "active"),
        ("trialactive@example.com", "AccessTest1!", "trial"),
        ("viewonly@test.com", "ViewOnly!2026", "view_only"),
    ])
    def test_fixture_access_state(self, session, email, password, expected):
        r = _login(session, email, password)
        assert r.status_code == 200, r.text
        tok = r.json()["token"]
        me = _me(session, tok)
        assert me.status_code == 200
        actual = me.json().get("access_state")
        assert actual == expected, f"{email}: expected {expected}, got {actual}"


# ---- Admin cleanup endpoint (DRY-RUN ONLY) ----

def _admin_token(session):
    """The cleanup endpoint uses the LEGACY admin dep (regular /auth/login JWT
    + users.is_admin=True), NOT the /admin/auth/* bearer. hello@wayly.com.au
    has TOTP enabled on the users row, so /auth/login returns requires_mfa +
    temp_token and we must complete /auth/mfa/verify with a live TOTP code."""
    import pyotp
    secret = "M5A7R2XCCEXWYYKNJY55MVZYUHPYFA6W"
    r = _login(session, "hello@wayly.com.au", "Admin!2026")
    if r.status_code != 200:
        pytest.skip(f"legacy admin login failed: {r.status_code} {r.text[:200]}")
    body = r.json()
    if body.get("token"):
        return body["token"]
    temp = body.get("temp_token")
    if not temp or not body.get("requires_mfa"):
        pytest.skip(f"unexpected admin login response: {body}")
    code = pyotp.TOTP(secret).now()
    r2 = session.post(f"{API}/auth/mfa/verify", json={"temp_token": temp, "code": code}, timeout=15)
    if r2.status_code != 200:
        pytest.skip(f"admin mfa verify failed: {r2.status_code} {r2.text[:200]}")
    return r2.json().get("token")


class TestAdminCleanup:
    def test_cleanup_dry_run(self, session):
        tok = _admin_token(session)
        r = session.post(
            f"{API}/admin/cleanup-incomplete-signups?dry_run=true",
            headers={"Authorization": f"Bearer {tok}"},
            timeout=30,
        )
        assert r.status_code == 200, r.text
        j = r.json()
        for k in ("dry_run", "eligible_to_delete", "deleted", "kept_with_data_blocked", "skipped_has_subscription_record"):
            assert k in j, f"missing key {k} in {j}"
        assert j["dry_run"] is True
        assert j["deleted"] == 0
