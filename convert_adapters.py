import os
import subprocess
import sys
from pathlib import Path

def main():
    adapters_dir = Path("style_bank/adapters")
    if not adapters_dir.exists():
        print(f"Adapters directory not found: {adapters_dir}")
        return
        
    llama_cpp_dir = Path("llama.cpp")
    if not llama_cpp_dir.exists():
        print("Cloning llama.cpp to run conversion...")
        subprocess.run(["git", "clone", "https://github.com/ggerganov/llama.cpp.git"], check=True)
        # Install requirements
        subprocess.run([sys.executable, "-m", "pip", "install", "-r", "llama.cpp/requirements.txt"], check=True)
    
    script_path = llama_cpp_dir / "convert_lora_to_gguf.py"
    if not script_path.exists():
        print(f"Error: {script_path} not found. Are you sure llama.cpp cloned correctly?")
        return
    
    # Iterate over directories in adapters_dir
    found_any = False
    for style_dir in adapters_dir.iterdir():
        if style_dir.is_dir() and style_dir.name != "checkpoints":
            if not (style_dir / "adapter_config.json").exists():
                print(f"Skipping {style_dir}: No adapter_config.json found.")
                continue
            
            found_any = True
            out_file = adapters_dir / f"{style_dir.name}.gguf"
            if out_file.exists():
                print(f"Skipping {style_dir}: {out_file} already exists.")
                continue
                
            print(f"Converting {style_dir} to GGUF...")
            try:
                subprocess.run([
                    sys.executable, str(script_path),
                    str(style_dir),
                    "--outfile", str(out_file),
                    "--base-model-id", "Qwen/Qwen2.5-7B-Instruct"
                ], check=True)
                print(f"Successfully created {out_file}")
            except subprocess.CalledProcessError as e:
                print(f"Failed to convert {style_dir}: {e}")
                
    if not found_any:
        print("No adapters found to convert. Make sure you run train_lora.py first!")

if __name__ == "__main__":
    main()
