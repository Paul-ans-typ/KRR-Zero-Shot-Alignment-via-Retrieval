import subprocess
import os
import sys
from pathlib import Path

# Resolve absolute paths relative to this script
backend_dir = Path(__file__).parent.absolute()
project_root = backend_dir.parent
venv_python = project_root / ".venv" / "Scripts" / "python.exe"

# Fallback for non-Windows environments if necessary
if not venv_python.exists():
    venv_python = project_root / ".venv" / "bin" / "python"

if __name__ == "__main__":
    print(f"--- Zero-Shot Alignment Backend ---")
    print(f"Project Root: {project_root}")
    print(f"Venv Python:  {venv_python}")
    print(f"-----------------------------------")
    
    if not venv_python.exists():
        print(f"ERROR: Virtual environment not found at {venv_python}")
        sys.exit(1)

    try:
        # Use -m uvicorn to ensure we use the package installed in the venv
        subprocess.run([
            str(venv_python), "-m", "uvicorn", 
            "backend.main:app", 
            "--host", "0.0.0.0", 
            "--port", "8000", 
            "--reload"
        ], cwd=str(project_root), check=True)
    except KeyboardInterrupt:
        print("\nShutting down server...")
    except subprocess.CalledProcessError as e:
        print(f"Server exited with error: {e}")
    except Exception as e:
        print(f"An unexpected error occurred: {e}")
