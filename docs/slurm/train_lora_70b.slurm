#!/bin/bash
#SBATCH --job-name=lora-70b-train
#SBATCH --output=logs/lora_70b_%j.out
#SBATCH --error=logs/lora_70b_%j.err
#SBATCH --partition=gpu              # adjust to your cluster's GPU partition name
#SBATCH --gres=gpu:a100:1
#SBATCH --cpus-per-task=16
#SBATCH --mem=128G
#SBATCH --time=08:00:00              # ~350 min for 10 adapters, padded for safety
#SBATCH --mail-type=END,FAIL

# ──────────────────────────────────────────────────────────────
# Train 10 LoRA adapters on Llama 3.1 70B-Instruct (QLoRA 4-bit)
# Single A100 80 GB — model loads in ~38 GB via NF4 quantization
# ──────────────────────────────────────────────────────────────

set -euo pipefail

# ── Environment ──────────────────────────────────────────────
module load cuda/12.1  2>/dev/null || true
module load anaconda3  2>/dev/null || true

source activate lora 2>/dev/null || conda activate lora

# ── Paths ────────────────────────────────────────────────────
REPO_DIR="${SLURM_SUBMIT_DIR:-.}"
cd "$REPO_DIR"
mkdir -p logs

export HF_HOME="${SCRATCH:-/tmp}/hf_cache"
export TRANSFORMERS_CACHE="$HF_HOME"
mkdir -p "$HF_HOME"

# ── Config overrides ─────────────────────────────────────────
export BASE_MODEL_NAME="meta-llama/Llama-3.1-70B-Instruct"
export TRAIN_PRECISION="qlora_4bit"  # NF4 quantization via bitsandbytes
export LORA_R=32                     # higher rank for 70B
export LORA_ALPHA=64
export TRAIN_EPOCHS=3
export TRAIN_BATCH_SIZE=1            # batch 1 to fit in 80 GB
export GRADIENT_ACCUMULATION=8       # effective batch = 8
export LEARNING_RATE=1e-4            # slightly lower for 70B
export MAX_SEQ_LENGTH=512
export USE_GRADIENT_CHECKPOINTING=1

# ── Run ──────────────────────────────────────────────────────
echo "=== Job $SLURM_JOB_ID started at $(date) ==="
echo "Node: $(hostname) | GPU: $(nvidia-smi --query-gpu=name,memory.total --format=csv,noheader)"
echo "Model: $BASE_MODEL_NAME | Precision: $TRAIN_PRECISION"
echo ""

python previous/run_pipeline.py --step train

echo ""
echo "=== Job finished at $(date) ==="
