"""One-off: rename legacy 'Statement Decoder' -> 'Statement Explainer' in
existing help_articles (preview DB). Titles become fully-qualified (public),
body prose uses the short name. Slugs/tags are left untouched."""
import asyncio
import os
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv

load_dotenv("/app/backend/.env")
db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]

# Ordered: full-title phrases first (-> fully-qualified), then generic.
REPL = [
    ("Do I Need an Account to Use the Statement Decoder?",
     "Do I Need an Account to Use the Support at Home Statement Explainer?"),
    ("How the Statement Decoder Works",
     "How the Support at Home Statement Explainer Works"),
    ("The Decoder is a co-pilot", "The Statement Explainer is a co-pilot"),
    ("Statement Decoder", "Statement Explainer"),
]


async def main():
    n = 0
    async for a in db.help_articles.find({}):
        changed = {}
        for field in ("title", "summary", "body_md", "meta_title"):
            v = a.get(field)
            if not isinstance(v, str):
                continue
            nv = v
            for old, new in REPL:
                nv = nv.replace(old, new)
            if nv != v:
                changed[field] = nv
        if changed:
            await db.help_articles.update_one({"_id": a["_id"]}, {"$set": changed})
            n += 1
            print("updated:", a.get("slug"), "->", changed.get("title", "(body only)"))
    print("total updated:", n)
    # sanity: any legacy left in published/public titles?
    left = await db.help_articles.count_documents({"title": {"$regex": "Statement Decoder"}})
    print("titles still containing 'Statement Decoder':", left)


asyncio.run(main())
