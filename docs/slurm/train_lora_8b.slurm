#!/bin/bash
#SBATCH --job-name=lora-8b-train
#SBATCH --output=logs/lora_8b_%j.out
#SBATCH --error=logs/lora_8b_%j.err
#SBATCH --partition=gpu              # adjust to your cluster's GPU partition name
#SBATCH --gres=gpu:a100:1
#SBATCH --cpus-per-task=8
#SBATCH --mem=64G
#SBATCH --time=02:00:00              # ~50 min for 10 adapters, padded for safety
#SBATCH --mail-type=END,FAIL

# ──────────────────────────────────────────────────────────────
# Train 10 LoRA adapters on Llama 3.1 8B-Instruct (fp16 LoRA)
# Single A100 80 GB — model loads in ~16 GB, plenty of room
# ──────────────────────────────────────────────────────────────

set -euo pipefail

# ── Environment ──────────────────────────────────────────────
# Adjust these to match your cluster setup
module load cuda/12.1  2>/dev/null || true
module load anaconda3  2>/dev/null || true

# Activate your conda env (create it once with the deps below)
# conda create -n lora python=3.11 pytorch torchvision torchaudio pytorch-cuda=12.1 -c pytorch -c nvidia
# conda activate lora && pip install transformers peft bitsandbytes accelerate sentence-transformers faiss-cpu tqdm
source activate lora 2>/dev/null || conda activate lora

# ── Paths ────────────────────────────────────────────────────
REPO_DIR="${SLURM_SUBMIT_DIR:-.}"
cd "$REPO_DIR"
mkdir -p logs

# HuggingFace cache — point to scratch if home is quota-limited
export HF_HOME="${SCRATCH:-/tmp}/hf_cache"
export TRANSFORMERS_CACHE="$HF_HOME"
mkdir -p "$HF_HOME"

# ── Config overrides ─────────────────────────────────────────
# These are picked up by the training script via env vars
export BASE_MODEL_NAME="meta-llama/Llama-3.1-8B-Instruct"
export TRAIN_PRECISION="fp16"        # fp16 LoRA (no quantization needed on A100)
export LORA_R=16
export LORA_ALPHA=32
export TRAIN_EPOCHS=3
export TRAIN_BATCH_SIZE=4
export GRADIENT_ACCUMULATION=2       # effective batch = 8
export LEARNING_RATE=2e-4
export MAX_SEQ_LENGTH=512
export USE_GRADIENT_CHECKPOINTING=1

# ── Run ──────────────────────────────────────────────────────
echo "=== Job $SLURM_JOB_ID started at $(date) ==="
echo "Node: $(hostname) | GPU: $(nvidia-smi --query-gpu=name --format=csv,noheader)"
echo "Model: $BASE_MODEL_NAME | Precision: $TRAIN_PRECISION"
echo ""

python previous/run_pipeline.py --step train

echo ""
echo "=== Job finished at $(date) ==="
