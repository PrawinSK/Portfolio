# S.K. Prawin · PRAWIN.BOT — Gamified Chatbot & RAG Portfolio

An interactive **gamified side-scroller + chatbot portfolio** tailored to S.K. Prawin's 7-level journey (2022–2027) and resume, featuring:
- **Custom Pixel-Art Miniature Prawin** modeled after his portrait (swept black hair, beard/mustache, and signature black-and-white vertical striped shirt).
- **Levels 1–7 Scroll/Keyboard Side-Scroller** with interactive mini-quests (`[F]` key), skill inventory, 8-bit Web Audio SFX (`SND`), and toggleable CRT scanlines (`CRT`).
- **Level 8 (`PRAWIN.RAG`)**: A **SQLite + Hybrid TF-IDF RAG Chatbot** (with optional Gemini LLM generation via `GEMINI_API_KEY`) trained on Levels 1–7, Resume, AXON, Smart Attendance System, Tritech, and Contact Links.
- **Admin-Only Knowledge Editor (`🔒 ADMIN`)**: Passcode-protected CMS where only Prawin can edit Levels 1–7, add/edit/delete RAG chunks, and change the passcode.

## Run Locally
```bash
pip install -r requirements.txt
python server.py
```
Open `http://127.0.0.1:8080`.

## Environment Variables
- `ADMIN_PASSCODE`: Sets the initial admin passcode when creating a fresh `portfolio_rag.db` (if omitted, a random one-time passcode is generated and printed in the server startup logs). You can also change the passcode anytime inside `🔒 ADMIN -> Passcode`.
- `GEMINI_API_KEY` *(optional)*: Enables `gemini-3.8-flash` grounded generation on top of the retrieved RAG chunks.
- `PORT` *(optional)*: Server port (defaults to `8080`).
