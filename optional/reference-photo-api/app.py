"""Private reference provider. Deploy behind an HTTPS reverse proxy."""
import os
import secrets
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import FileResponse

ROOT = Path(os.environ.get("PHOTO_DIR", "photos")).resolve()
ORIGIN = os.environ["PUBLIC_ORIGIN"].rstrip("/")
KEY = os.environ["PHOTO_API_KEY"]
if not ORIGIN.startswith("https://") or len(KEY) < 32:
    raise RuntimeError("Set an HTTPS PUBLIC_ORIGIN and random PHOTO_API_KEY")


def authorize(authorization: str = Header("")):
    if not secrets.compare_digest(authorization.encode(), ("Bearer " + KEY).encode()):
        raise HTTPException(401)


app = FastAPI(dependencies=[Depends(authorize)], docs_url=None, redoc_url=None, openapi_url=None)


def files():
    import hashlib
    return {
        hashlib.sha256(p.name.encode()).hexdigest(): p
        for p in sorted(ROOT.iterdir())
        if p.is_file() and p.resolve().parent == ROOT and p.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp")
    }


@app.get("/photos")
def photos(cursor: int = 0):
    if cursor < 0:
        raise HTTPException(400)
    items = list(files().items())
    end = cursor + 500
    return {
        "version": 1,
        "photos": [
            {"id": i, "url": f"{ORIGIN}/image/{i}", "title": p.stem[:180], "updated_at": str(p.stat().st_mtime_ns)}
            for i, p in items[cursor:end]
        ],
        "next_cursor": str(end) if end < len(items) else None,
    }


@app.get("/image/{photo_id}")
def image(photo_id: str):
    p = files().get(photo_id)
    if p is None:
        raise HTTPException(404)
    return FileResponse(p)
