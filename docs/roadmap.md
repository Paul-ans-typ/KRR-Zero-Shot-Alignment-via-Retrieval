# Roadmap — Zero-Shot Alignment via Retrieval

## 1. Scale Up LoRA Training to Larger Base Models

### 1a. Laptop 4090 (16 GB VRAM) — 8B models

**Model candidates (pick one):**

| Model | Params | Why |
|---|---|---|
| `meta-llama/Llama-3.1-8B-Instruct` | 8B | Strong instruction following, Ollama-native, already used in judge pipeline |
| `google/gemma-2-9b-it` | 9B | Good style transfer, matches Gemma used in 3-LLM eval |
| `mistralai/Mistral-7B-Instruct-v0.3` | 7B | Lighter, different family from judge (reduces bias) |

**How it fits in 16 GB:**
- QLoRA (4-bit NF4 quantization via `bitsandbytes`) loads the base model in ~5 GB
- LoRA trainable params ~10–20 M (rank 16–32 on all attention projections)
- Optimizer states + activations fit in the remaining ~10 GB with gradient checkpointing
- Batch size 2 + gradient accumulation 4 = effective batch 8

**Estimated training time (per adapter, 100 examples, 3 epochs):**

| Config | Time per adapter | All 10 adapters |
|---|---|---|
| QLoRA rank-16, batch 2, grad-accum 4 | ~5–8 min | ~50–80 min |
| QLoRA rank-32, batch 2, grad-accum 4 | ~7–12 min | ~70–120 min |

These are conservative estimates. The 4090 laptop has strong FP16/BF16 throughput (~330 TFLOPS with sparsity); LoRA training on 100 examples is very fast.

**Changes needed:**
- [ ] Update `previous/src/config.py` to support model profiles (tiny, 8b, 70b) with appropriate LoRA + quant settings
- [ ] Add `bitsandbytes` 4-bit loading to `train_adapters.py`
- [ ] Add gradient checkpointing and gradient accumulation
- [ ] Update chat template (TinyLlama uses `<|user|>`, Llama 3.1 uses `<|start_header_id|>user<|end_header_id|>`)
- [ ] Update `generate.py` to load the new adapters with the matching base model

### 1b. SOL Supercomputer (A100 80 GB) — 70B models

**Model candidates:**

| Model | Params | VRAM (QLoRA 4-bit) | VRAM (LoRA fp16) |
|---|---|---|---|
| `meta-llama/Llama-3.1-70B-Instruct` | 70B | ~38 GB | ~140 GB (2× A100) |
| `Qwen/Qwen2.5-72B-Instruct` | 72B | ~40 GB | ~144 GB (2× A100) |
| `meta-llama/Llama-3.1-8B-Instruct` | 8B | ~5 GB | ~16 GB |

A single A100 80 GB can run QLoRA on 70B comfortably, or full LoRA fp16 on 8B.

**Estimated training time on A100 80 GB:**

| Model | Quant | Time per adapter (100 ex, 3 epochs) | All 10 |
|---|---|---|---|
| Llama 3.1 8B | fp16 LoRA | ~3–5 min | ~30–50 min |
| Llama 3.1 70B | QLoRA 4-bit | ~20–35 min | ~200–350 min |

**Changes needed:**
- [ ] SLURM job scripts (see `docs/slurm/`) for single-GPU and multi-GPU training
- [ ] DeepSpeed / FSDP config for multi-GPU 70B fp16 training if needed
- [ ] Script to export trained LoRA adapters from the cluster (rsync / scp)

### 1c. Post-Training: Connect Adapters to Ollama (3-LLM pipeline)

The 3-LLM pipeline currently runs Style in **prompt mode** because TinyLlama adapters don't transfer. With adapters retrained on Llama 3.1 8B:

- [ ] Convert LoRA adapters to GGUF format using `llama.cpp`'s `convert_lora_to_gguf.py`
- [ ] Create Ollama Modelfiles with `ADAPTER ./style_adapter.gguf`
- [ ] Flip `STYLE_MODE = "lora"` in `judge/config.py`
- [ ] Re-run 3-LLM evaluation to measure lift from real LoRA vs prompt-only styling

---

## 2. SLURM Job Scripts for SOL Supercomputer

Located in `docs/slurm/`. See those files for ready-to-submit scripts:

| Script | Purpose |
|---|---|
| `train_lora_8b.slurm` | Train all 10 LoRA adapters on Llama 3.1 8B (single A100) |
| `train_lora_70b.slurm` | Train all 10 LoRA adapters on Llama 3.1 70B with QLoRA (single A100) |

**Cluster prep checklist:**
- [ ] Set up conda environment on SOL with PyTorch 2.x + CUDA 12
- [ ] Install: `transformers`, `peft`, `bitsandbytes`, `accelerate`, `sentence-transformers`, `faiss-cpu`
- [ ] Clone repo and upload training data
- [ ] Verify GPU allocation: `srun --gres=gpu:a100:1 --pty nvidia-smi`
- [ ] Test single adapter training before submitting full job

---

## 3. Full-Stack Application (React + FastAPI + Ollama)

### Architecture

```
┌─────────────────────────────────────────────────┐
│                   Frontend (React)               │
│  ┌──────────┐  ┌──────────┐  ┌───────────────┐  │
│  │ Chat UI  │  │ Style    │  │ Trace Viewer  │  │
│  │          │  │ Selector │  │ (judge steps) │  │
│  └────┬─────┘  └────┬─────┘  └───────┬───────┘  │
│       └──────────────┼────────────────┘          │
│                      │ REST / WebSocket           │
├──────────────────────┼──────────────────────────┤
│                   Backend (FastAPI)               │
│  ┌──────────┐  ┌──────────┐  ┌───────────────┐  │
│  │ /chat    │  │ /styles  │  │ /traces       │  │
│  │ endpoint │  │ endpoint │  │ endpoint      │  │
│  └────┬─────┘  └────┬─────┘  └───────────────┘  │
│       │              │                            │
│  ┌────┴──────────────┴────┐                      │
│  │  Orchestrator Service   │                      │
│  │  (Knowledge→Style→Judge)│                      │
│  └────┬───────────────────┘                      │
│       │                                           │
│  ┌────┴─────┐  ┌──────────┐  ┌───────────────┐  │
│  │ Ollama   │  │ FAISS    │  │ Style Bank    │  │
│  │ Client   │  │ Index    │  │ (cards+LoRA)  │  │
│  └──────────┘  └──────────┘  └───────────────┘  │
├──────────────────────────────────────────────────┤
│                   Ollama (sidecar)                │
│  llama3.1:8b / mistral:7b / custom LoRA models   │
└──────────────────────────────────────────────────┘
```

### 3a. Backend (FastAPI)

Location: `backend/`

**Endpoints:**

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/styles` | List all style cards with tags and descriptions |
| `POST` | `/api/chat` | Main endpoint: `{ preference, prompt }` → styled response |
| `POST` | `/api/chat/stream` | SSE streaming version of `/chat` — streams draft, style attempts, judge verdicts |
| `GET` | `/api/traces` | List saved traces |
| `GET` | `/api/traces/{id}` | Get a single trace with full pipeline detail |
| `GET` | `/api/health` | Health check (Ollama reachable, FAISS loaded, models available) |

**Key implementation details:**
- [ ] Wrap existing `judge/agents/orchestrator.py` as a FastAPI service
- [ ] FAISS index + style cards loaded once at startup (lifespan event)
- [ ] Ollama client reused from `judge/agents/ollama_client.py`
- [ ] SSE streaming for real-time pipeline visibility (draft → style → judge → final)
- [ ] CORS middleware for React dev server
- [ ] Pydantic models for request/response validation

**Files to create:**
```
backend/
├── main.py                 # FastAPI app, lifespan, CORS
├── routers/
│   ├── chat.py             # /api/chat and /api/chat/stream
│   ├── styles.py           # /api/styles
│   └── traces.py           # /api/traces
├── services/
│   ├── orchestrator.py     # Wraps judge/agents/orchestrator for async
│   ├── retriever.py        # FAISS retrieval service (singleton)
│   └── ollama.py           # Async Ollama client
├── models/
│   └── schemas.py          # Pydantic request/response models
├── requirements.txt
└── Dockerfile
```

### 3b. Frontend (React)

Location: `frontend/`

**Pages / Components:**

| Component | Description |
|---|---|
| `ChatPage` | Main chat interface with preference input and styled responses |
| `StyleSelector` | Browse/search style cards, or type a free-form preference |
| `ResponseCard` | Shows the styled response with metadata (style used, similarity score) |
| `TraceViewer` | Expandable panel showing the pipeline steps: draft → style attempts → judge verdicts |
| `StyleBadge` | Tag chip showing the matched style with score |
| `ComparisonView` | Side-by-side: base model vs styled output |

**Tech stack:**
- React 18+ with TypeScript
- Tailwind CSS for styling
- Vite for bundling
- `EventSource` / `fetch` with SSE for streaming responses

**Files to create:**
```
frontend/
├── src/
│   ├── App.tsx
│   ├── main.tsx
│   ├── api/
│   │   └── client.ts           # API client + SSE stream helper
│   ├── components/
│   │   ├── ChatPage.tsx
│   │   ├── StyleSelector.tsx
│   │   ├── ResponseCard.tsx
│   │   ├── TraceViewer.tsx
│   │   └── ComparisonView.tsx
│   └── types/
│       └── index.ts            # TypeScript interfaces matching backend schemas
├── index.html
├── package.json
├── tailwind.config.js
├── tsconfig.json
├── vite.config.ts
└── Dockerfile
```

---

## 4. Dockerization

### Container layout

```
docker-compose.yml
├── ollama        (GPU, serves LLMs)
├── backend       (FastAPI, orchestrator, FAISS)
└── frontend      (Nginx serving React build)
```

### docker-compose.yml plan

| Service | Image | Ports | Volumes | GPU |
|---|---|---|---|---|
| `ollama` | `ollama/ollama:latest` | 11434 | `ollama_data:/root/.ollama` | Yes (runtime: nvidia) |
| `backend` | Custom (Python 3.11-slim) | 8000 | `./style_bank`, `./data` | No (talks to Ollama over network) |
| `frontend` | Custom (Node build → Nginx) | 3000 → 80 | — | No |

**Implementation details:**
- [ ] `backend/Dockerfile` — multi-stage: install deps → copy code → uvicorn entrypoint
- [ ] `frontend/Dockerfile` — multi-stage: `npm run build` → copy to `nginx:alpine`
- [ ] `docker-compose.yml` with service dependencies, health checks, GPU passthrough
- [ ] `.env` file for configurable model names, Ollama host, ports
- [ ] Init script that auto-pulls Ollama models on first run
- [ ] Bind-mount `style_bank/` and `data/` so FAISS index + style cards are shared

### Dockerfiles

**backend/Dockerfile:**
```dockerfile
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

**frontend/Dockerfile:**
```dockerfile
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
```

---

## 5. Improve Retrieval (Existing TODO items)

- [ ] Keyword / BM25 rerank on top of MiniLM embedding retrieval
- [ ] Judge-in-the-loop re-selection: if `style_score < 3`, try next top-K style
- [ ] Evaluate `all-MiniLM-L12-v2` or `bge-base-en-v1.5` for better embedding quality
- [ ] Hybrid retrieval: dense (FAISS) + sparse (BM25) with reciprocal rank fusion

---

## 6. Fix Judge Self-Preference Bias

- [ ] Run Judge on a **different model family** from Knowledge/Style (e.g., Mistral for judge, Llama for gen)
- [ ] Add a second judge (panel of 2) and take the stricter verdict
- [ ] Log per-judge agreement rates to measure inter-rater reliability

---

## 7. Expand Training Data

- [ ] Run `generate_training_data.py` to grow each style from 20 → 100+ examples via Gemini
- [ ] Add human review pass: flag low-quality Gemini outputs before training
- [ ] Diversify topics further (add domain-specific prompts: medical, legal, creative writing)
- [ ] Add multi-turn examples to support conversational style consistency

---

## 8. Task Priority Order

This is the recommended execution order:

| # | Task | Blocked by |
|---|---|---|
| 1 | Generate more training data (Gemini script) | — |
| 2 | Train 8B LoRA adapters on laptop 4090 | Task 1 |
| 3 | Train 70B LoRA adapters on SOL (SLURM) | Task 1 |
| 4 | Convert LoRA → GGUF, integrate with Ollama | Task 2 or 3 |
| 5 | Build FastAPI backend | Task 4 (for full LoRA path) or can start with prompt mode |
| 6 | Build React frontend | Task 5 (needs API) |
| 7 | Dockerize everything | Tasks 5 + 6 |
| 8 | Fix judge bias + improve retrieval | Can run in parallel with 5–7 |
