"""Signup abuse guards: disposable / throwaway email-domain blocklist.

Kept deliberately simple and dependency-free. The list covers the common
throwaway providers bots use to create junk accounts. It is NOT exhaustive
(an exhaustive list is a moving target); it pairs with per-IP/per-email rate
limiting and a form honeypot for defence in depth.
"""
from __future__ import annotations

# Lower-case bare domains. Match is on the exact registrable domain.
DISPOSABLE_DOMAINS: set[str] = {
    "mailinator.com", "guerrillamail.com", "guerrillamail.info", "guerrillamail.biz",
    "guerrillamail.net", "guerrillamail.org", "grr.la", "sharklasers.com",
    "10minutemail.com", "10minutemail.net", "20minutemail.com", "tempmail.com",
    "temp-mail.org", "temp-mail.io", "tempmailo.com", "tempmail.net",
    "throwawaymail.com", "throwaway.email", "yopmail.com", "yopmail.net",
    "yopmail.fr", "maildrop.cc", "getnada.com", "nada.email", "dispostable.com",
    "trashmail.com", "trashmail.net", "trash-mail.com", "mailnesia.com",
    "mohmal.com", "fakeinbox.com", "fakemailgenerator.com", "emailondeck.com",
    "mailcatch.com", "spamgourmet.com", "mytemp.email", "tempinbox.com",
    "mintemail.com", "mailexpire.com", "jetable.org", "spam4.me", "33mail.com",
    "inboxkitten.com", "burnermail.io", "anonaddy.com", "anonaddy.me",
    "mailsac.com", "harakirimail.com", "tempr.email", "discard.email",
    "discardmail.com", "mailnull.com", "spambog.com", "spambox.us",
    "tempemail.net", "tempemail.com", "fakemail.net", "wegwerfmail.de",
    "wegwerfmail.net", "einrot.com", "cuvox.de", "dayrep.com", "armyspy.com",
    "rhyta.com", "superrito.com", "teleworm.us", "gustr.com", "jourrapide.com",
    "mailtemp.net", "luxusmail.org", "moakt.com", "tmail.ws", "1secmail.com",
    "1secmail.org", "1secmail.net", "emltmp.com", "linshiyouxiang.net",
    "vmani.com", "mailpoof.com", "emailfake.com", "robot-mail.com",
    "tempmailaddress.com", "minuteinbox.com", "mailme24.com",
}


def _domain_of(email: str) -> str:
    try:
        return (email or "").strip().lower().rsplit("@", 1)[1]
    except (IndexError, AttributeError):
        return ""


def is_disposable_email(email: str) -> bool:
    """True when the email's domain is a known disposable/throwaway provider."""
    return _domain_of(email) in DISPOSABLE_DOMAINS
