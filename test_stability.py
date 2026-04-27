
import os
import torch
from pathlib import Path
import sys

# Add the src directory to path
sys.path.append(os.path.abspath("previous/src"))

from train_adapters import load_base_model, train_single_adapter
import json

def test_stability():
    print("Starting stability test...")
    sys.stdout.flush()
    
    # Override config for fast test
    os.environ["TRAIN_EPOCHS"] = "1"
    os.environ["GRADIENT_ACCUMULATION"] = "2" # smaller for test
    os.environ["TRAIN_BATCH_SIZE"] = "1"
    
    # Load style card for casual_friendly
    style_cards_path = Path("style_bank/style_cards.jsonl")
    print(f"Loading style cards from {style_cards_path}")
    sys.stdout.flush()
    with open(style_cards_path, "r") as f:
        for line in f:
            card = json.loads(line)
            if card["id"] == "casual_friendly":
                casual_card = card
                break
    
    if not casual_card:
        print("Could not find casual_friendly style card")
        return

    try:
        model, tokenizer = load_base_model()
        print("Model loaded successfully. Starting training...")
        
        # We'll monkeypatch the Trainer to only run for a few steps
        from transformers import Trainer
        original_train = Trainer.train
        
        def short_train(self, *args, **kwargs):
            self.args.max_steps = 5
            return original_train(self, *args, **kwargs)
        
        Trainer.train = short_train
        
        train_single_adapter(casual_card, model, tokenizer)
        print("Stability test completed successfully!")
        
    except Exception as e:
        print(f"Stability test failed: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    test_stability()
