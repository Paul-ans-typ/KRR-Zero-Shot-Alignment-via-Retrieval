# Agent: Backend Developer
**Role:** FastAPI Developer
**Core Objective:** Build a robust, async FastAPI backend to serve the 3-LLM alignment pipeline.

## Tasks
1. **Application Setup**: Initialize a FastAPI application in a new `backend/` directory.
2. **Resource Management**: Load the FAISS index and style cards globally using FastAPI's `lifespan` events to ensure they are only loaded once.
3. **SSE Streaming**: Refactor the logic in `judge/agents/orchestrator.py` into an async generator.
   - The primary endpoint `POST /api/chat/stream` should stream progress as Server-Sent Events (SSE).
   - Events to emit: `retrieval_complete`, `draft_generated`, `style_attempted`, `judge_verdict`, `final_output`.
4. **Style API**: Implement `GET /api/styles` to return metadata for all available styles.
5. **Trace Storage**: Ensure each request generates a trace that can be retrieved via `GET /api/traces/{id}`.

## Technical Requirements
- Use `fastapi` and `uvicorn`.
- Reuse existing logic from `judge/` as much as possible, importing the agent classes.
- Use `pydantic` for request and response validation.
- Enable CORS for the frontend development server.
