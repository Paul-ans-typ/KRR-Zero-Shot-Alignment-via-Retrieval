"""
Train LoRA adapters for style alignment.
This script uses Unsloth (if installed) for fast 4-bit training, 
falling back to standard HuggingFace PEFT/Transformers if not.

Usage:
    python train_lora.py                      # train all styles found in data/training
    python train_lora.py --style pirate_slang # train specific style
"""

import os
import glob
import json
import argparse
from pathlib import Path
import torch

# Try importing Unsloth for ultra-fast training, fallback to HF standard
try:
    from unsloth import FastLanguageModel
    from unsloth import is_bfloat16_supported
    HAS_UNSLOTH = True
    print("[INFO] Unsloth found! Using optimized 4-bit LoRA training.")
except ImportError:
    HAS_UNSLOTH = False
    print("[WARN] Unsloth not found. Falling back to standard HuggingFace PEFT.")
    from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
    from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training

from datasets import Dataset
from trl import SFTTrainer
from transformers import TrainingArguments

# Model configuration
MODEL_NAME = "Qwen/Qwen2.5-7B-Instruct"
MAX_SEQ_LENGTH = 2048
TRAINING_DIR = Path("data/training")
ADAPTERS_DIR = Path("style_bank/adapters")

def load_training_data(style_id: str) -> Dataset:
    path = TRAINING_DIR / f"{style_id}.jsonl"
    if not path.exists():
        raise FileNotFoundError(f"Training data not found for style {style_id}: {path}")
    
    prompts = []
    answers = []
    texts = []
    
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            if not line.strip(): continue
            data = json.loads(line)
            prompt = data["prompt"]
            answer = data["answer"]
            
            # Use Qwen ChatML formatting so it matches inference formatting
            text = f"<|im_start|>user\n{prompt}<|im_end|>\n<|im_start|>assistant\n{answer}<|im_end|>"
            
            prompts.append(prompt)
            answers.append(answer)
            texts.append(text)
            
    return Dataset.from_dict({
        "prompt": prompts,
        "answer": answers,
        "text": texts
    })

def train_style(style_id: str):
    print(f"\n" + "="*50)
    print(f"[INFO] Starting LoRA training for style: {style_id}")
    print("="*50)
    
    dataset = load_training_data(style_id)
    print(f"Loaded {len(dataset)} examples for {style_id}")
    
    if HAS_UNSLOTH:
        bf16_supported = is_bfloat16_supported()
        model, tokenizer = FastLanguageModel.from_pretrained(
            model_name = MODEL_NAME,
            max_seq_length = MAX_SEQ_LENGTH,
            dtype = None, # Auto-detect
            load_in_4bit = True,
        )
        
        # Add LoRA adapters
        model = FastLanguageModel.get_peft_model(
            model,
            r = 16, # Rank
            target_modules = ["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
            lora_alpha = 16,
            lora_dropout = 0,
            bias = "none",
            use_gradient_checkpointing = "unsloth",
            random_state = 3407,
            use_rslora = False,
        )
    else:
        bf16_supported = torch.cuda.is_bf16_supported() if torch.cuda.is_available() else False
        # Fallback HF PEFT configuration
        tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME, trust_remote_code=True)
        tokenizer.pad_token = tokenizer.eos_token
        
        compute_dtype = torch.bfloat16 if bf16_supported else torch.float16
        bnb_config = BitsAndBytesConfig(
            load_in_4bit=True,
            bnb_4bit_use_double_quant=True,
            bnb_4bit_quant_type="nf4",
            bnb_4bit_compute_dtype=compute_dtype
        )
        
        model = AutoModelForCausalLM.from_pretrained(
            MODEL_NAME,
            quantization_config=bnb_config,
            device_map="auto",
            trust_remote_code=True,
        )
        model = prepare_model_for_kbit_training(model)
        
        config = LoraConfig(
            r=16,
            lora_alpha=16,
            target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
            lora_dropout=0.05,
            bias="none",
            task_type="CAUSAL_LM"
        )
        model = get_peft_model(model, config)
    
    # Ensure output directory exists
    output_dir = ADAPTERS_DIR / style_id
    output_dir.mkdir(parents=True, exist_ok=True)
    
    # Training Arguments
    # 100 examples is very small, so we use batch_size=2 and high gradient accumulation
    # to simulate a batch size of 8. We train for 2-3 epochs.
    training_args = TrainingArguments(
        per_device_train_batch_size = 2,
        gradient_accumulation_steps = 4,
        warmup_steps = 10,
        num_train_epochs = 3, # 3 epochs is good for 100 examples
        learning_rate = 2e-4,
        fp16 = not bf16_supported,
        bf16 = bf16_supported,
        logging_steps = 5,
        optim = "adamw_8bit",
        weight_decay = 0.01,
        lr_scheduler_type = "linear",
        seed = 3407,
        output_dir = (output_dir / "checkpoints").as_posix(),
        save_strategy="epoch",
        report_to="none" # Disable wandb etc
    )
    
    trainer = SFTTrainer(
        model = model,
        tokenizer = tokenizer,
        train_dataset = dataset,
        dataset_text_field = "text",
        max_seq_length = MAX_SEQ_LENGTH,
        packing = False,
        args = training_args,
    )
    
    print("[INFO] Starting training loop...")
    trainer.train()
    
    print(f"[INFO] Training complete! Saving adapter to {output_dir}")
    if HAS_UNSLOTH:
        model.save_pretrained(str(output_dir))
        tokenizer.save_pretrained(str(output_dir))
    else:
        trainer.model.save_pretrained(str(output_dir))
        tokenizer.save_pretrained(str(output_dir))
        
    print(f"[SUCCESS] Style '{style_id}' adapter ready!")
    
    # Free memory
    del model
    del tokenizer
    del trainer
    del dataset

def main():
    parser = argparse.ArgumentParser(description="Train LoRA adapters for styles")
    parser.add_argument("--style", type=str, help="Specific style ID to train (e.g. pirate_slang)")
    args = parser.parse_args()
    
    if not TRAINING_DIR.exists():
        print(f"ERROR: Training directory {TRAINING_DIR} not found.")
        return
        
    if args.style:
        train_style(args.style)
    else:
        # Train all available jsonl files
        jsonl_files = list(TRAINING_DIR.glob("*.jsonl"))
        if not jsonl_files:
            print(f"No training data found in {TRAINING_DIR}")
            return
            
        import subprocess
        import sys
        
        for file in jsonl_files:
            style_id = file.stem
            print(f"\n" + "="*50)
            print(f"[INFO] Launching subprocess to train style: {style_id}")
            print("="*50)
            
            # Run the training in a separate process to guarantee complete VRAM cleanup
            try:
                subprocess.run([sys.executable, __file__, "--style", style_id], check=True)
            except subprocess.CalledProcessError as e:
                print(f"[ERROR] Training failed for {style_id}. Continuing to next style...")

if __name__ == "__main__":
    main()
