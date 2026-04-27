"""Thin wrapper over Ollama's chat API with consistent generate() signature.

Every role (Knowledge, Style, Judge) talks to Ollama through this wrapper so
parameters stay uniform and we have one place to handle retries / errors.

Includes fallback retry logic and context window expansion (num_ctx=8192) to
handle long style cards.
"""

from ollama import AsyncClient

from config import OLLAMA_HOST, MAX_NEW_TOKENS


NUM_CTX = 8192


class OllamaClient:
    def __init__(self, model: str, host: str = OLLAMA_HOST):
        self.model = model
        self.client = AsyncClient(host=host)

    async def create_model(self, model_name: str, base_model: str, adapter_path: str) -> None:
        """Create a new model in Ollama using the CLI."""
        print(f"[ollama_client] Creating model '{model_name}' with adapter '{adapter_path}'...")
        import subprocess
        import os
        import tempfile
        
        host = self.client._client.base_url if hasattr(self.client, '_client') else OLLAMA_HOST
        if str(host).endswith('/'):
            host = str(host)[:-1]
            
        modelfile_content = f"FROM {base_model}\nADAPTER {adapter_path}\n"
        
        try:
            with tempfile.NamedTemporaryFile(mode='w', delete=False) as f:
                f.write(modelfile_content)
                temp_path = f.name
                
            env = os.environ.copy()
            env["OLLAMA_HOST"] = str(host)
            
            # Use ollama CLI to parse and create the model, which handles file uploads
            # properly in newer Ollama API versions.
            result = subprocess.run(
                ["ollama", "create", model_name, "-f", temp_path],
                env=env,
                capture_output=True,
                text=True
            )
            
            if result.returncode != 0:
                print(f"[ollama_client] Failed to create model: {result.stderr}")
            else:
                print(f"[ollama_client] Successfully created model {model_name}.")
                
        finally:
            if 'temp_path' in locals() and os.path.exists(temp_path):
                os.remove(temp_path)

    async def _chat(self, messages: list[dict], temperature: float, top_p: float,
                    max_new_tokens: int, stop: list[str] | None) -> str:
        options = {
            "temperature": temperature,
            "top_p": top_p,
            "num_predict": max_new_tokens,
            "num_ctx": NUM_CTX,
            "repeat_penalty": 1.15,
        }
        if stop:
            options["stop"] = stop

        resp = await self.client.chat(
            model=self.model,
            messages=messages,
            options=options,
        )
        return (resp["message"]["content"] or "").strip()

    async def generate(self, prompt: str, system: str | None = None,
                       temperature: float = 0.7, top_p: float = 0.9,
                       max_new_tokens: int = MAX_NEW_TOKENS,
                       stop: list[str] | None = None) -> str:
        messages = []
        if system:
            messages.append({"role": "system", "content": system})
        messages.append({"role": "user", "content": prompt})

        out = await self._chat(messages, temperature, top_p, max_new_tokens, stop)
        if out:
            return out

        # Retry once with a slight temperature bump before giving up.
        retry_temp = min(temperature + 0.1, 1.0)
        out = await self._chat(messages, retry_temp, top_p, max_new_tokens, stop)
        if not out:
            print(f"[ollama_client] WARNING: empty response from model={self.model} "
                  f"after retry")
        return out
