# Zero-Shot Alignment via Retrieval (3-LLM Architecture)

Align LLM outputs to user preferences by retrieving pre-trained style representations at inference time. Given a natural language preference description (e.g., "be formal and academic"), the system retrieves the best-matching style from a bank of curated styles and utilizes a multi-agent control loop to generate preference-aligned responses.

This repository features a full end-to-end application including a React frontend, FastAPI backend, and an Ollama-powered 3-LLM orchestrator.

## The 3-LLM Orchestrator (Knowledge / Style / Judge)

The core pipeline decomposes generation, stylization, and quality gating so they no longer compete inside a single model's context window. 

```mermaid
flowchart TD
    U[User Preference + Query] --> EMB[MiniLM Embedding]
    EMB --> FAISS[FAISS Style Index]
    FAISS --> TOPK[Top-K Style Cards]

    U --> K[Knowledge LLM<br/>neutral factual draft]
    K --> DRAFT[Draft]

    TOPK --> S[Style LLM<br/>rewrites draft in style]
    DRAFT --> S
    S --> STYLED[Styled Answer]

    STYLED --> J{Judge LLM<br/>JSON verdict + cosine}
    DRAFT --> J
    TOPK --> J

    J -->|accept| OUT[Final Response]
    J -->|revise_style| S
    J -->|content_drift| S
    J -->|wrong_style: next top-K| S
```

| Role | Model (via Ollama) | Input | Output |
|---|---|---|---|
| Knowledge LLM | `qwen2.5:7b-instruct` | User query | Neutral factual draft |
| Style LLM | `qwen2.5:7b-instruct` | Draft + style card + preference | Rewritten answer in target style |
| Judge LLM | `qwen2.5:7b-instruct` | Draft + styled + style card | JSON `JudgeVerdict` |

*Models are fully configurable in `judge/config.py`.*

> **Note on Style Representation:** The high-level definition of this project relies on LoRA adapter composition. Currently, the system runs the Style LLM in **prompt mode** (injecting the FAISS-retrieved Style Card into the prompt). The long-term roadmap includes training LoRA adapters on the Qwen base model and exporting them to GGUF format so Ollama can hot-swap them via the `ADAPTER` directive.

## Project Structure

```
├── backend/                     # FastAPI backend (SSE streaming, PostgreSQL trace storage)
├── frontend/                    # React 19 UI (real-time pipeline visualization via React Flow)
├── judge/                       # The 3-LLM core ML pipeline
│   ├── run_pipeline.py          #   CLI entry point: --step {evaluate,demo}
│   ├── config.py                #   Model configs, thresholds, embedding settings
│   ├── retrieve.py              #   FAISS StyleRetriever
│   └── agents/                  #   Knowledge, Style, Judge, Orchestrator, schemas
├── style_bank/                  # Style definitions
│   ├── style_cards.jsonl        #   10 curated styles with instructions and examples
│   └── adapters/                #   Trained LoRA adapters (gitignored, ~1.8 GB)
├── data/                        # FAISS index and datasets (index files gitignored)
├── results/                     # Pipeline outputs and traces (gitignored)
├── train_lora.py                # QLoRA adapter training (Unsloth + PEFT)
├── convert_adapters.py          # Convert LoRA → GGUF for Ollama
├── generate_training_data.py    # Generate training examples via Gemini API
└── docker-compose.yml           # Full-stack deployment (Ollama + PostgreSQL + backend + frontend)
```

## Setup & Installation

### Requirements
- Python 3.10+
- Node.js 20+
- Ollama
- CUDA GPU (NVIDIA) for local inference; CPU inference is supported but slow

### Pull Models

Ensure Ollama is running (`ollama serve`), then pull the required model:
```bash
ollama pull qwen2.5:7b-instruct
```

### Install Dependencies

**Backend & Judge (Python):**
```bash
pip install -r requirements.txt
pip install -r backend/requirements.txt
```

**Frontend (Node):**
```bash
cd frontend
npm install
```

## Usage

### 1. CLI / Terminal Mode

You can run the pipeline locally in the terminal to evaluate it or try an interactive demo:

```bash
# 3-LLM evaluation on curated dataset
python judge/run_pipeline.py --step evaluate

# Interactive demo (shows draft, style attempt, and judge verdicts)
python judge/run_pipeline.py --step demo
```

Outputs are persisted to `results/evaluation_results_3llm.json` and `results/traces/trace_NN.json`.

### 2. Full-Stack Web Application

The project includes a robust streaming web interface to visualize the multi-agent reasoning.

**Start the Backend:**
```bash
cd backend
python main.py
```
*(Runs on `http://localhost:8000`)*

**Start the Frontend:**
```bash
cd frontend
npm run dev
```
*(Runs on `http://localhost:5173`)*

The React frontend utilizes SSE (Server-Sent Events) to stream the orchestrator's progress in real-time, displaying the transition from Knowledge Draft → Style Rewrite → Judge Verdict.

### 3. Docker (Optional)

Spins up the full stack — Ollama (with GPU passthrough), PostgreSQL, backend, and frontend — in one command. No local Ollama installation required.

```bash
docker-compose up --build
```

> **Note:** Requires the [NVIDIA Container Toolkit](https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/install-guide.html) for GPU passthrough to the Ollama container. On first run, pull the required model inside the Ollama container: `docker exec -it <ollama_container> ollama pull qwen2.5:7b-instruct`

## Roadmap

- **Hybrid retrieval** — combine dense FAISS search with sparse BM25 reranking using reciprocal rank fusion for more robust style matching
