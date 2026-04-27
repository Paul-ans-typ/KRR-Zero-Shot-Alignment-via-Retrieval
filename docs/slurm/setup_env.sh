#!/bin/bash
# ──────────────────────────────────────────────────────────────
# One-time environment setup for SOL supercomputer
# Run this interactively BEFORE submitting SLURM jobs:
#   srun --gres=gpu:a100:1 --cpus-per-task=8 --mem=32G --time=00:30:00 --pty bash
#   bash docs/slurm/setup_env.sh
# ──────────────────────────────────────────────────────────────

set -euo pipefail

module load cuda/12.1  2>/dev/null || true
module load anaconda3  2>/dev/null || true

# Create conda environment
conda create -n lora python=3.11 -y
source activate lora 2>/dev/null || conda activate lora

# PyTorch with CUDA 12.1
pip install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu121

# Project dependencies
pip install transformers>=4.38.0
pip install peft>=0.9.0
pip install bitsandbytes>=0.42.0
pip install accelerate>=0.27.0
pip install sentence-transformers>=2.5.0
pip install faiss-cpu>=1.7.4
pip install datasets>=2.18.0
pip install tqdm numpy pandas scikit-learn

# Verify
python -c "import torch; print(f'PyTorch {torch.__version__}, CUDA available: {torch.cuda.is_available()}')"
python -c "import bitsandbytes; print('bitsandbytes OK')"
python -c "import peft; print(f'PEFT {peft.__version__}')"

echo ""
echo "Environment 'lora' is ready. Submit jobs with:"
echo "  sbatch docs/slurm/train_lora_8b.slurm"
echo "  sbatch docs/slurm/train_lora_70b.slurm"
