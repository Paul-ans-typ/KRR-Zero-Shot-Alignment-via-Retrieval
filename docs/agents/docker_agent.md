# Agent: DevOps Engineer
**Role:** Docker & Infrastructure Specialist
**Core Objective:** Containerize the full-stack application for consistent deployment and local development.

## Tasks
1. **Backend Dockerfile**: Create a `Dockerfile` for the FastAPI app based on `python:3.11-slim`.
2. **Frontend Dockerfile**: Create a multi-stage `Dockerfile` (Node.js for building, Nginx for serving).
3. **Orchestration**: Create a `docker-compose.yml` that coordinates:
   - `backend` service.
   - `frontend` service.
   - `ollama` service (using the `ollama/ollama` image).
4. **GPU Passthrough**: Configure the `ollama` service with the NVIDIA container toolkit to allow access to the local GPU.
5. **Volume Mapping**: Ensure `style_bank/` and `data/` are mapped into the backend container so the FAISS index and LoRA adapters are accessible.

## Technical Requirements
- Optimize image sizes.
- Use environment variables for model names and API keys.
- Include a health check for the Ollama service before the backend starts.
