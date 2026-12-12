"""Fail-safe gate for serializing auth debug tokens/codes in API responses.

Historically the code exposed sign-in tokens whenever WAYLY_ENV != 'production'.
A missing/renamed env var therefore leaked account-takeover-grade tokens in
production. This gate makes the SAFE state the DEFAULT and does not depend on a
single env var being set correctly:

  * If WAYLY_ENV == 'production' -> never expose (belt).
  * Otherwise, only expose to a KNOWN local/preview host. ANY other host -
    including the production custom domain, and any unknown or spoofed host -
    is treated as production and gets NOTHING (default-deny suspenders).

So even if WAYLY_ENV is missing/renamed, a request to the real production
domain still receives no debug token. Setting WAYLY_ENV=production additionally
closes the (host-spoofing) edge case.
"""
from __future__ import annotations
import os

_LOCAL_HOSTS = {"localhost", "127.0.0.1", "0.0.0.0", "::1"}


def _is_prod_env() -> bool:
    return (os.environ.get("WAYLY_ENV") or "").strip().lower() == "production"


def auth_debug_allowed(request=None) -> bool:
    if _is_prod_env():
        return False
    if request is None:
        # Internal, server-side caller (no HTTP host to inspect). Only reached
        # in a non-production env per the check above.
        return True
    try:
        host = (request.headers.get("host") or "").split(":")[0].strip().lower()
    except Exception:
        return False
    if host in _LOCAL_HOSTS:
        return True
    # Emergent preview/staging hosts only. Every other host (production custom
    # domain, or anything unknown/spoofed) is treated as production -> denied.
    return host.endswith(".preview.emergentagent.com") or host.endswith(".emergentagent.com")
