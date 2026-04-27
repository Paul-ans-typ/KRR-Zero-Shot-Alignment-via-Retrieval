"""Shared configuration for the 3-LLM (Knowledge / Style / Judge) pipeline.

Inference runs through Ollama. Make sure the models below are pulled:

    ollama pull qwen2.5:7b-instruct

The sentence-transformers embedder still runs locally for FAISS retrieval and
for the judge's content-preservation cosine.
"""

from pathlib import Path
import os

# Repo root — one level above judge/
PROJECT_ROOT = Path(__file__).parent.parent

# Shared paths
STYLE_BANK_DIR = PROJECT_ROOT / "style_bank"
STYLE_CARDS_PATH = STYLE_BANK_DIR / "style_cards.jsonl"
ADAPTERS_DIR = STYLE_BANK_DIR / "adapters"
OLLAMA_ADAPTERS_DIR = Path(os.getenv("OLLAMA_ADAPTERS_DIR", str(ADAPTERS_DIR.absolute())))
INDEX_DIR = PROJECT_ROOT / "data"
TRAINING_DATA_DIR = PROJECT_ROOT / "data" / "training"
RESULTS_DIR = PROJECT_ROOT / "results"
TRACES_DIR = RESULTS_DIR / "traces"

# Ollama
OLLAMA_HOST = os.getenv("OLLAMA_HOST", "http://localhost:11434")

# Per-role models (Ollama tags).
# Currently we default to Qwen for all roles, but using a different model
# family for the judge (e.g., mistral) can reduce self-preference bias.
KNOWLEDGE_MODEL = os.getenv("KNOWLEDGE_MODEL", "qwen2.5:7b-instruct")
STYLE_MODEL = os.getenv("STYLE_MODEL", "qwen2.5:7b-instruct")
JUDGE_MODEL = os.getenv("JUDGE_MODEL", "qwen2.5:7b-instruct")

# Embedding model for FAISS retrieval + judge content cosine.
EMBEDDING_MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"

# Retrieval
TOP_K = 5
TEMPERATURE = 0.1

# Generation
MAX_NEW_TOKENS = 256

# Orchestrator control loop
MAX_REVISIONS = 2
JUDGE_STYLE_PASS_THRESHOLD = 4     # judge must rate styled ≥ this (1–5) to accept
CONTENT_PRESERVATION_MIN = 0.70    # cosine(draft, styled) ≥ this or flag drift

# Style-role mode. Defaults to "prompt" (retrieved style card injected into
# the Ollama prompt). Can be set to "lora" to dynamically load GGUF adapters
# into Ollama via Modelfiles.
STYLE_MODE = os.getenv("STYLE_MODE", "prompt")  # one of {"prompt", "lora"}
