import os
import sys
import json
import asyncio
from typing import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sse_starlette.sse import EventSourceResponse

# Add project root to path so we can import judge modules
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# Also add judge dir for direct relative imports if needed
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "judge"))

from judge.agents.orchestrator import Orchestrator
from judge.config import STYLE_CARDS_PATH, TRACES_DIR

# DB imports
from backend.database import init_db, AsyncSessionLocal, DBTrace
from sqlalchemy import select
import time

# --- Models ---

class ChatRequest(BaseModel):
    query: str
    preference: str
    top_k: int = 3

# --- State ---

orchestrator: Orchestrator = None

@asynccontextmanager
async def lifespan(app: FastAPI):
    global orchestrator
    print("[backend] Initializing database...")
    await init_db()
    
    # Migrate old traces if any
    TRACES_DIR.mkdir(parents=True, exist_ok=True)
    if TRACES_DIR.exists():
        async with AsyncSessionLocal() as session:
            for p in TRACES_DIR.glob("*.json"):
                result = await session.execute(select(DBTrace).where(DBTrace.id == p.stem))
                if not result.scalar_one_or_none():
                    try:
                        with open(p, "r") as f:
                            data = json.load(f)
                        db_trace = DBTrace(
                            id=p.stem,
                            query=data.get("query", ""),
                            style=data.get("final_style_id", ""),
                            timestamp=p.stat().st_mtime,
                            data=data
                        )
                        session.add(db_trace)
                    except Exception as e:
                        print(f"[backend] Failed to migrate trace {p.stem}: {e}")
            await session.commit()
            
    print("[backend] Loading orchestrator resources...")
    # This loads FAISS, sentence-transformers, etc.
    orchestrator = Orchestrator()
    yield
    print("[backend] Shutting down...")

app = FastAPI(title="Zero-Shot Alignment API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Routes ---

@app.get("/api/health")
async def health():
    return {
        "status": "ok",
        "models": {
            "knowledge": orchestrator.knowledge.client.model,
            "style": orchestrator.style.client.model,
            "judge": orchestrator.judge.client.model
        }
    }

@app.get("/api/styles")
async def get_styles():
    try:
        styles = []
        with open(STYLE_CARDS_PATH, "r") as f:
            for line in f:
                if line.strip():
                    styles.append(json.loads(line))
        return styles
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/chat/stream")
async def chat_stream(req: ChatRequest):
    async def event_generator() -> AsyncGenerator[dict, None]:
        last_trace = None
        try:
            async for event_type, trace in orchestrator.stream(req.query, req.preference, top_k=req.top_k):
                last_trace = trace
                yield {
                    "event": event_type,
                    "data": json.dumps(trace.to_dict(), default=str)
                }
            
            # Save the trace once the pipeline is complete
            if last_trace:
                import uuid
                trace_id = str(uuid.uuid4())
                
                # Save to database
                async with AsyncSessionLocal() as session:
                    db_trace = DBTrace(
                        id=trace_id,
                        query=last_trace.query,
                        style=last_trace.final_style_id or "",
                        timestamp=time.time(),
                        data=json.loads(json.dumps(last_trace.to_dict(), default=str))
                    )
                    session.add(db_trace)
                    await session.commit()
                
        except Exception as e:
            yield {
                "event": "error",
                "data": json.dumps({"detail": str(e)})
            }

    return EventSourceResponse(event_generator())

@app.get("/api/traces")
async def list_traces():
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            select(DBTrace).order_by(DBTrace.timestamp.desc())
        )
        traces = result.scalars().all()
        return [
            {
                "id": t.id,
                "query": t.query,
                "style": t.style,
                "timestamp": t.timestamp
            }
            for t in traces
        ]

@app.get("/api/traces/{trace_id}")
async def get_trace(trace_id: str):
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            select(DBTrace).where(DBTrace.id == trace_id)
        )
        trace = result.scalar_one_or_none()
        if not trace:
            raise HTTPException(status_code=404, detail="Trace not found")
        return trace.data

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
