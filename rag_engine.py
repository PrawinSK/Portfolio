"""SQLite-backed Hybrid RAG Engine & Admin Knowledge Store for Prawin's Portfolio."""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
from pathlib import Path
from typing import Any

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from data_seed import DEFAULT_LEVELS, PROFILE, RESUME_CHUNKS

DB_PATH = Path(__file__).resolve().parent / "portfolio_rag.db"

QUERY_ALIASES = {
    "adson": "axon interview portal",
    "iconnio": "icanio technologies internship",
    "mail": "email prawinsk2005",
    "call": "phone number contact",
    "hire": "2027 seeking contact email linkedin",
    "reach": "contact email phone linkedin github",
    "cv": "resume summary education skills experience",
    "projects": "axon smart attendance tritech",
    "awards": "nec google student ambassador hackathon nptel forage",
    "who": "prawin summary education",
    "story": "level 1 level 2 level 3 level 4 level 5 level 6 level 7",
}


def _hash_passcode(passcode: str, salt: str) -> str:
    dk = hashlib.pbkdf2_hmac("sha256", passcode.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return dk.hex()


def _tokenize(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9\+\.#]+", text.lower()))


class PortfolioRAGEngine:
    def __init__(self, db_path: Path = DB_PATH) -> None:
        self.db_path = db_path
        self.vectorizer: TfidfVectorizer | None = None
        self.matrix = None
        self.chunks_cache: list[dict[str, Any]] = []
        self._init_db()
        self.rebuild_index()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS levels (
                    level_num INTEGER PRIMARY KEY,
                    years TEXT NOT NULL,
                    age_label TEXT NOT NULL,
                    title TEXT NOT NULL,
                    subtitle TEXT NOT NULL,
                    theme TEXT NOT NULL,
                    outfit TEXT NOT NULL,
                    mood TEXT NOT NULL,
                    hearts INTEGER NOT NULL DEFAULT 3,
                    dialogue TEXT NOT NULL,
                    story TEXT NOT NULL,
                    skills_json TEXT NOT NULL,
                    quest_prompt TEXT NOT NULL,
                    quest_done TEXT NOT NULL,
                    landmark_title TEXT NOT NULL,
                    landmark_sub TEXT NOT NULL,
                    links_json TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS knowledge_chunks (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    category TEXT NOT NULL,
                    content TEXT NOT NULL,
                    tags TEXT NOT NULL DEFAULT '',
                    is_level_synced INTEGER NOT NULL DEFAULT 0,
                    updated_at REAL NOT NULL
                );

                CREATE TABLE IF NOT EXISTS admin_config (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );
                """
            )

            # Seed levels if empty
            existing_levels = conn.execute("SELECT COUNT(*) FROM levels").fetchone()[0]
            if existing_levels == 0:
                for lvl in DEFAULT_LEVELS:
                    conn.execute(
                        """
                        INSERT INTO levels (
                            level_num, years, age_label, title, subtitle, theme, outfit, mood,
                            hearts, dialogue, story, skills_json, quest_prompt, quest_done,
                            landmark_title, landmark_sub, links_json
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            lvl["level_num"],
                            lvl["years"],
                            lvl["age_label"],
                            lvl["title"],
                            lvl["subtitle"],
                            lvl["theme"],
                            lvl["outfit"],
                            lvl["mood"],
                            lvl["hearts"],
                            lvl["dialogue"],
                            lvl["story"],
                            json.dumps(lvl["skills"]),
                            lvl["quest_prompt"],
                            lvl["quest_done"],
                            lvl["landmark_title"],
                            lvl["landmark_sub"],
                            json.dumps(lvl["links"]),
                        ),
                    )

            # Seed knowledge chunks if empty
            existing_chunks = conn.execute("SELECT COUNT(*) FROM knowledge_chunks").fetchone()[0]
            if existing_chunks == 0:
                now = time.time()
                for lvl in DEFAULT_LEVELS:
                    self._upsert_level_chunk_conn(conn, lvl, now)
                for chunk in RESUME_CHUNKS:
                    conn.execute(
                        """
                        INSERT INTO knowledge_chunks (id, title, category, content, tags, is_level_synced, updated_at)
                        VALUES (?, ?, ?, ?, ?, 0, ?)
                        """,
                        (chunk["id"], chunk["title"], chunk["category"], chunk["content"], chunk["tags"], now),
                    )

            # Seed admin passcode & signing secret if absent
            has_hash = conn.execute("SELECT value FROM admin_config WHERE key='passcode_hash'").fetchone()
            if not has_hash:
                default_pass = os.environ.get("ADMIN_PASSCODE")
                if not default_pass:
                    default_pass = secrets.token_urlsafe(9)
                    print(f"[PRAWIN.BOT] Generated initial Admin Passcode: {default_pass} (set ADMIN_PASSCODE env var to customize)")
                salt = secrets.token_hex(16)
                secret = secrets.token_hex(32)
                conn.execute("INSERT OR REPLACE INTO admin_config (key, value) VALUES ('passcode_salt', ?)", (salt,))
                conn.execute(
                    "INSERT OR REPLACE INTO admin_config (key, value) VALUES ('passcode_hash', ?)",
                    (_hash_passcode(default_pass, salt),),
                )
                conn.execute("INSERT OR REPLACE INTO admin_config (key, value) VALUES ('session_secret', ?)", (secret,))

    def _upsert_level_chunk_conn(self, conn: sqlite3.Connection, lvl: dict[str, Any], ts: float) -> None:
        chunk_id = f"level-{lvl['level_num']}"
        title = f"Level {lvl['level_num']} ({lvl['years']}): {lvl['title']}"
        links_text = " ".join(f"{l['label']}: {l['url']}" for l in lvl.get("links", []))
        skills_text = ", ".join(lvl.get("skills", []))
        content = f"{lvl['subtitle']}. {lvl['story']} Skills unlocked: {skills_text}."
        if links_text:
            content += f" Links: {links_text}"
        tags = f"level {lvl['level_num']} {lvl['years']} {lvl['title']} {skills_text}".lower()
        conn.execute(
            """
            INSERT INTO knowledge_chunks (id, title, category, content, tags, is_level_synced, updated_at)
            VALUES (?, ?, ?, ?, ?, 1, ?)
            ON CONFLICT(id) DO UPDATE SET
                title=excluded.title,
                category=excluded.category,
                content=excluded.content,
                tags=excluded.tags,
                is_level_synced=1,
                updated_at=excluded.updated_at
            """,
            (chunk_id, title, f"Level {lvl['level_num']}", content, tags, ts),
        )

    def get_levels(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM levels ORDER BY level_num ASC").fetchall()
        result = []
        for r in rows:
            result.append(
                {
                    "level_num": r["level_num"],
                    "years": r["years"],
                    "age_label": r["age_label"],
                    "title": r["title"],
                    "subtitle": r["subtitle"],
                    "theme": r["theme"],
                    "outfit": r["outfit"],
                    "mood": r["mood"],
                    "hearts": r["hearts"],
                    "dialogue": r["dialogue"],
                    "story": r["story"],
                    "skills": json.loads(r["skills_json"]),
                    "quest_prompt": r["quest_prompt"],
                    "quest_done": r["quest_done"],
                    "landmark_title": r["landmark_title"],
                    "landmark_sub": r["landmark_sub"],
                    "links": json.loads(r["links_json"]),
                }
            )
        return result

    def get_chunks(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT id, title, category, content, tags, is_level_synced, updated_at FROM knowledge_chunks ORDER BY is_level_synced DESC, id ASC"
            ).fetchall()
        return [dict(r) for r in rows]

    def rebuild_index(self) -> int:
        self.chunks_cache = self.get_chunks()
        if not self.chunks_cache:
            self.vectorizer = None
            self.matrix = None
            return 0
        corpus = [
            f"{c['title']} {c['category']} {c['tags']} {c['content']}" for c in self.chunks_cache
        ]
        self.vectorizer = TfidfVectorizer(ngram_range=(1, 2), stop_words="english", lowercase=True)
        self.matrix = self.vectorizer.fit_transform(corpus)
        return len(self.chunks_cache)

    def update_level(self, level_num: int, payload: dict[str, Any]) -> dict[str, Any] | None:
        levels = {l["level_num"]: l for l in self.get_levels()}
        if level_num not in levels:
            return None
        cur = levels[level_num]
        updated = {
            "level_num": level_num,
            "years": str(payload.get("years", cur["years"])).strip(),
            "age_label": str(payload.get("age_label", cur["age_label"])).strip(),
            "title": str(payload.get("title", cur["title"])).strip(),
            "subtitle": str(payload.get("subtitle", cur["subtitle"])).strip(),
            "theme": str(payload.get("theme", cur["theme"])).strip(),
            "outfit": str(payload.get("outfit", cur["outfit"])).strip(),
            "mood": str(payload.get("mood", cur["mood"])).strip(),
            "hearts": int(payload.get("hearts", cur["hearts"])),
            "dialogue": str(payload.get("dialogue", cur["dialogue"])).strip(),
            "story": str(payload.get("story", cur["story"])).strip(),
            "skills": payload.get("skills", cur["skills"]),
            "quest_prompt": str(payload.get("quest_prompt", cur["quest_prompt"])).strip(),
            "quest_done": str(payload.get("quest_done", cur["quest_done"])).strip(),
            "landmark_title": str(payload.get("landmark_title", cur["landmark_title"])).strip(),
            "landmark_sub": str(payload.get("landmark_sub", cur["landmark_sub"])).strip(),
            "links": payload.get("links", cur["links"]),
        }
        now = time.time()
        with self._connect() as conn:
            conn.execute(
                """
                UPDATE levels SET
                    years=?, age_label=?, title=?, subtitle=?, theme=?, outfit=?, mood=?,
                    hearts=?, dialogue=?, story=?, skills_json=?, quest_prompt=?, quest_done=?,
                    landmark_title=?, landmark_sub=?, links_json=?
                WHERE level_num=?
                """,
                (
                    updated["years"],
                    updated["age_label"],
                    updated["title"],
                    updated["subtitle"],
                    updated["theme"],
                    updated["outfit"],
                    updated["mood"],
                    updated["hearts"],
                    updated["dialogue"],
                    updated["story"],
                    json.dumps(updated["skills"]),
                    updated["quest_prompt"],
                    updated["quest_done"],
                    updated["landmark_title"],
                    updated["landmark_sub"],
                    json.dumps(updated["links"]),
                    level_num,
                ),
            )
            self._upsert_level_chunk_conn(conn, updated, now)
        self.rebuild_index()
        return updated

    def create_chunk(self, title: str, category: str, content: str, tags: str = "") -> dict[str, Any]:
        slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:32] or "note"
        chunk_id = f"custom-{slug}-{secrets.token_hex(3)}"
        now = time.time()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO knowledge_chunks (id, title, category, content, tags, is_level_synced, updated_at)
                VALUES (?, ?, ?, ?, ?, 0, ?)
                """,
                (chunk_id, title.strip(), category.strip(), content.strip(), tags.strip(), now),
            )
        self.rebuild_index()
        return {"id": chunk_id, "title": title.strip(), "category": category.strip(), "content": content.strip(), "tags": tags.strip(), "is_level_synced": 0, "updated_at": now}

    def update_chunk(self, chunk_id: str, title: str, category: str, content: str, tags: str = "") -> dict[str, Any] | None:
        now = time.time()
        with self._connect() as conn:
            cur = conn.execute("SELECT id FROM knowledge_chunks WHERE id=?", (chunk_id,)).fetchone()
            if not cur:
                return None
            conn.execute(
                """
                UPDATE knowledge_chunks SET title=?, category=?, content=?, tags=?, updated_at=?
                WHERE id=?
                """,
                (title.strip(), category.strip(), content.strip(), tags.strip(), now, chunk_id),
            )
        self.rebuild_index()
        return {"id": chunk_id, "title": title.strip(), "category": category.strip(), "content": content.strip(), "tags": tags.strip(), "updated_at": now}

    def delete_chunk(self, chunk_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute("DELETE FROM knowledge_chunks WHERE id=? AND is_level_synced=0", (chunk_id,))
            deleted = cur.rowcount > 0
        if deleted:
            self.rebuild_index()
        return deleted

    # --- Admin auth ---
    def verify_passcode(self, passcode: str) -> bool:
        with self._connect() as conn:
            salt = conn.execute("SELECT value FROM admin_config WHERE key='passcode_salt'").fetchone()["value"]
            expected = conn.execute("SELECT value FROM admin_config WHERE key='passcode_hash'").fetchone()["value"]
        return hmac.compare_digest(_hash_passcode(passcode, salt), expected)

    def update_passcode(self, new_passcode: str) -> None:
        salt = secrets.token_hex(16)
        new_hash = _hash_passcode(new_passcode, salt)
        with self._connect() as conn:
            conn.execute("INSERT OR REPLACE INTO admin_config (key, value) VALUES ('passcode_salt', ?)", (salt,))
            conn.execute("INSERT OR REPLACE INTO admin_config (key, value) VALUES ('passcode_hash', ?)", (new_hash,))

    def _session_secret(self) -> str:
        with self._connect() as conn:
            return conn.execute("SELECT value FROM admin_config WHERE key='session_secret'").fetchone()["value"]

    def issue_session_token(self, ttl_seconds: int = 86_400) -> str:
        exp = int(time.time()) + ttl_seconds
        payload = f"prawin-admin|{exp}"
        sig = hmac.new(self._session_secret().encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()
        return f"{payload}|{sig}"

    def verify_session_token(self, token: str | None) -> bool:
        if not token:
            return False
        parts = token.split("|")
        if len(parts) != 3 or parts[0] != "prawin-admin":
            return False
        try:
            exp = int(parts[1])
        except ValueError:
            return False
        if exp < int(time.time()):
            return False
        payload = f"{parts[0]}|{parts[1]}"
        expected_sig = hmac.new(self._session_secret().encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()
        return hmac.compare_digest(parts[2], expected_sig)

    # --- RAG Retrieval & Grounded Answer Generation ---
    def _expand_query(self, query: str) -> str:
        tokens = _tokenize(query)
        expansions = [QUERY_ALIASES[t] for t in tokens if t in QUERY_ALIASES]
        if expansions:
            return f"{query} {' '.join(expansions)}"
        return query

    def retrieve(self, query: str, top_k: int = 4) -> list[dict[str, Any]]:
        if not self.chunks_cache or self.vectorizer is None or self.matrix is None:
            return []

        expanded = self._expand_query(query)
        q_vec = self.vectorizer.transform([expanded])
        cos_scores = cosine_similarity(q_vec, self.matrix).flatten()

        q_tokens = _tokenize(expanded)
        scored: list[tuple[float, dict[str, Any]]] = []
        for idx, chunk in enumerate(self.chunks_cache):
            c_tokens = _tokenize(f"{chunk['title']} {chunk['category']} {chunk['tags']} {chunk['content']}")
            overlap = len(q_tokens & c_tokens) / max(1, len(q_tokens))
            title_tokens = _tokenize(f"{chunk['title']} {chunk['tags']}")
            title_boost = len(q_tokens & title_tokens) / max(1, len(q_tokens))
            score = float(cos_scores[idx]) * 0.65 + overlap * 0.20 + title_boost * 0.35
            scored.append((score, chunk))

        scored.sort(key=lambda item: item[0], reverse=True)
        top = [(s, c) for s, c in scored[:top_k] if s > 0.03]
        if not top:
            # Fallback to summary + contact if query is very broad (e.g. "hi" or "tell me everything")
            fallback_ids = {"resume-summary", "level-4", "level-7", "contact-profiles"}
            top = [(0.25, c) for c in self.chunks_cache if c["id"] in fallback_ids][:top_k]

        results = []
        for s, c in top:
            results.append(
                {
                    "id": c["id"],
                    "title": c["title"],
                    "category": c["category"],
                    "score": round(min(0.99, s), 3),
                    "snippet": c["content"][:220] + ("..." if len(c["content"]) > 220 else ""),
                    "content": c["content"],
                }
            )
        return results

    def answer_query(self, query: str) -> dict[str, Any]:
        q_clean = query.strip()
        if not q_clean:
            return {
                "answer": "Ask me anything about Prawin's 7 career levels, AXON, Smart Attendance System, Icanio internships, skills, or contact links!",
                "sources": [],
                "mode": "local-rag",
                "retrieved_count": 0,
            }

        # Check quick greeting
        if q_clean.lower() in {"hi", "hello", "hey", "yo", "start", "help"}:
            return {
                "answer": (
                    "Hey! I'm PRAWIN.RAG — trained on S.K. Prawin's 7-level journey (2022–2027) and resume. "
                    "Ask me about AXON, the CNN Smart Attendance System, his 3 on-site stints at Icanio Technologies, "
                    "the 2026 resilience trial, or how to hire/contact him for 2027 SDE / AI-ML roles!"
                ),
                "sources": self.retrieve("prawin summary projects 2027", top_k=3),
                "mode": "local-rag",
                "retrieved_count": 3,
            }

        retrieved = self.retrieve(q_clean, top_k=4)
        context_block = "\n\n".join(
            f"[{r['category']} | {r['title']}]\n{r['content']}" for r in retrieved
        )

        # Optional Gemini API generation when GEMINI_API_KEY / GOOGLE_API_KEY is configured
        api_key = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
        if api_key:
            try:
                from google import genai
                from google.genai import types

                client = genai.Client()
                system_prompt = (
                    f"You are PRAWIN.RAG, the interactive portfolio AI assistant for {PROFILE['name']} ({PROFILE['title']}). "
                    "Answer the visitor's question concisely, accurately, and enthusiastically using ONLY the retrieved portfolio context below. "
                    "Include relevant URLs or email/phone from context when helpful. Never invent facts not present in the context."
                )
                resp = client.models.generate_content(
                    model="gemini-3.8-flash",
                    contents=f"Retrieved Context:\n{context_block}\n\nVisitor Question: {q_clean}",
                    config=types.GenerateContentConfig(system_instruction=system_prompt, temperature=0.3),
                )
                if resp and getattr(resp, "text", None):
                    return {
                        "answer": resp.text.strip(),
                        "sources": retrieved,
                        "mode": "gemini-rag",
                        "retrieved_count": len(retrieved),
                    }
            except Exception:
                pass  # Graceful fallback to deterministic grounded RAG synthesizer

        answer = self._synthesize_local_rag(q_clean, retrieved)
        return {
            "answer": answer,
            "sources": retrieved,
            "mode": "local-rag",
            "retrieved_count": len(retrieved),
        }

    def _synthesize_local_rag(self, query: str, retrieved: list[dict[str, Any]]) -> str:
        if not retrieved:
            return (
                "I couldn't find an exact match in Prawin's current knowledge base. "
                "Try asking about Levels 1–7, AXON, Smart Attendance System, Icanio Technologies, Tritech, "
                "Google Student Ambassador, or Prawin's contact details (prawinsk2005@gmail.com)."
            )

        q_tokens = _tokenize(self._expand_query(query))
        lines: list[str] = []
        primary = retrieved[0]
        lines.append(f"**{primary['title']}**\n{primary['content']}")

        # Add complementary details from secondary retrieved chunks without repetition
        for chunk in retrieved[1:3]:
            if chunk["score"] >= 0.12:
                sentences = re.split(r"(?<=[.!?])\s+", chunk["content"])
                best_sents = sorted(
                    sentences,
                    key=lambda s: len(_tokenize(s) & q_tokens),
                    reverse=True,
                )
                pick = best_sents[0] if best_sents else chunk["snippet"]
                if pick and pick not in lines[0]:
                    lines.append(f"• **{chunk['title']}**: {pick}")

        return "\n\n".join(lines)
