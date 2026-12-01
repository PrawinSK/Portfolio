"""FastAPI server for Prawin's Gamified Chatbot + RAG Portfolio."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import Cookie, FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from data_seed import PROFILE
from rag_engine import PortfolioRAGEngine

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"

app = FastAPI(title="PRAWIN.QUEST // Gamified RAG Portfolio")
rag = PortfolioRAGEngine()

COOKIE_NAME = "prawin_admin_session"


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000)


class LoginRequest(BaseModel):
    passcode: str = Field(..., min_length=1, max_length=128)


class PasscodeChangeRequest(BaseModel):
    current_passcode: str = Field(..., min_length=1, max_length=128)
    new_passcode: str = Field(..., min_length=4, max_length=128)


class LevelUpdateRequest(BaseModel):
    years: str | None = None
    age_label: str | None = None
    title: str | None = None
    subtitle: str | None = None
    mood: str | None = None
    hearts: int | None = Field(default=None, ge=0, le=3)
    dialogue: str | None = None
    story: str | None = None
    skills: list[str] | None = None
    quest_prompt: str | None = None
    quest_done: str | None = None
    landmark_title: str | None = None
    landmark_sub: str | None = None
    links: list[dict[str, str]] | None = None


class ChunkPayload(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    category: str = Field(..., min_length=2, max_length=60)
    content: str = Field(..., min_length=5, max_length=4000)
    tags: str = Field(default="", max_length=400)


def _require_admin(session_cookie: str | None) -> None:
    if not rag.verify_session_token(session_cookie):
        raise HTTPException(status_code=401, detail="Admin authentication required.")


@app.get("/api/portfolio")
def get_portfolio() -> dict[str, Any]:
    levels = rag.get_levels()
    chunks = rag.get_chunks()
    all_skills: list[str] = []
    seen = set()
    for lvl in levels:
        for sk in lvl["skills"]:
            if sk not in seen:
                seen.add(sk)
                all_skills.append(sk)
    return {
        "profile": PROFILE,
        "levels": levels,
        "total_skills": len(all_skills),
        "rag_chunk_count": len(chunks),
        "gemini_enabled": bool(os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")),
    }


@app.get("/api/rag/chunks")
def get_public_chunks() -> dict[str, Any]:
    chunks = rag.get_chunks()
    return {
        "count": len(chunks),
        "chunks": [
            {
                "id": c["id"],
                "title": c["title"],
                "category": c["category"],
                "is_level_synced": bool(c["is_level_synced"]),
                "preview": c["content"][:160] + ("..." if len(c["content"]) > 160 else ""),
            }
            for c in chunks
        ],
    }


@app.post("/api/chat")
def chat_endpoint(payload: ChatRequest) -> dict[str, Any]:
    return rag.answer_query(payload.message)


# --- Admin Auth & CRUD Endpoints ---
@app.get("/api/admin/status")
def admin_status(prawin_admin_session: str | None = Cookie(default=None)) -> dict[str, bool]:
    return {"authenticated": rag.verify_session_token(prawin_admin_session)}


@app.post("/api/admin/login")
def admin_login(payload: LoginRequest, response: Response) -> dict[str, bool]:
    if not rag.verify_passcode(payload.passcode):
        raise HTTPException(status_code=401, detail="Invalid admin passcode.")
    token = rag.issue_session_token()
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        max_age=86_400,
    )
    return {"authenticated": True}


@app.post("/api/admin/logout")
def admin_logout(response: Response) -> dict[str, bool]:
    response.delete_cookie(key=COOKIE_NAME)
    return {"authenticated": False}


@app.get("/api/admin/data")
def admin_get_data(prawin_admin_session: str | None = Cookie(default=None)) -> dict[str, Any]:
    _require_admin(prawin_admin_session)
    return {
        "levels": rag.get_levels(),
        "chunks": rag.get_chunks(),
    }


@app.put("/api/admin/levels/{level_num}")
def admin_update_level(
    level_num: int,
    payload: LevelUpdateRequest,
    prawin_admin_session: str | None = Cookie(default=None),
) -> dict[str, Any]:
    _require_admin(prawin_admin_session)
    clean_payload = {k: v for k, v in payload.model_dump().items() if v is not None}
    updated = rag.update_level(level_num, clean_payload)
    if not updated:
        raise HTTPException(status_code=404, detail="Level not found.")
    return {"level": updated, "rag_chunk_count": len(rag.chunks_cache)}


@app.post("/api/admin/chunks")
def admin_create_chunk(
    payload: ChunkPayload,
    prawin_admin_session: str | None = Cookie(default=None),
) -> dict[str, Any]:
    _require_admin(prawin_admin_session)
    created = rag.create_chunk(payload.title, payload.category, payload.content, payload.tags)
    return {"chunk": created, "rag_chunk_count": len(rag.chunks_cache)}


@app.put("/api/admin/chunks/{chunk_id}")
def admin_update_chunk(
    chunk_id: str,
    payload: ChunkPayload,
    prawin_admin_session: str | None = Cookie(default=None),
) -> dict[str, Any]:
    _require_admin(prawin_admin_session)
    updated = rag.update_chunk(chunk_id, payload.title, payload.category, payload.content, payload.tags)
    if not updated:
        raise HTTPException(status_code=404, detail="Chunk not found.")
    return {"chunk": updated, "rag_chunk_count": len(rag.chunks_cache)}


@app.delete("/api/admin/chunks/{chunk_id}")
def admin_delete_chunk(
    chunk_id: str,
    prawin_admin_session: str | None = Cookie(default=None),
) -> dict[str, Any]:
    _require_admin(prawin_admin_session)
    ok = rag.delete_chunk(chunk_id)
    if not ok:
        raise HTTPException(status_code=400, detail="Only custom chunks can be deleted (edit levels to update level chunks).")
    return {"deleted": True, "rag_chunk_count": len(rag.chunks_cache)}


@app.post("/api/admin/passcode")
def admin_change_passcode(
    payload: PasscodeChangeRequest,
    prawin_admin_session: str | None = Cookie(default=None),
) -> dict[str, bool]:
    _require_admin(prawin_admin_session)
    if not rag.verify_passcode(payload.current_passcode):
        raise HTTPException(status_code=400, detail="Current passcode is incorrect.")
    rag.update_passcode(payload.new_passcode)
    return {"updated": True}


app.mount("/assets", StaticFiles(directory=str(STATIC_DIR / "assets")), name="assets")
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/")
def serve_index() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", "8080"))
    host = os.environ.get("HOST", "0.0.0.0" if "PORT" in os.environ else "127.0.0.1")
    uvicorn.run("server:app", host=host, port=port, reload=False)
