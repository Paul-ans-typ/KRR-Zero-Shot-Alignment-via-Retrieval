import httpx
import asyncio

async def run():
    payloads = [
        {
            "model": "test1",
            "from": "qwen2.5:7b-instruct",
            "adapters": {"/adapters/eli5_simple.gguf": "/adapters/eli5_simple.gguf"}
        },
        {
            "model": "test2",
            "from": "qwen2.5:7b-instruct",
            "adapters": ["/adapters/eli5_simple.gguf"]
        },
        {
            "model": "test3",
            "from": "qwen2.5:7b-instruct",
            "files": {"/adapters/eli5_simple.gguf": "/adapters/eli5_simple.gguf"}
        }
    ]
    async with httpx.AsyncClient() as client:
        for p in payloads:
            print(f"Trying: {p}")
            resp = await client.post('http://ollama:11434/api/create', json=p)
            print(resp.status_code, resp.text)

asyncio.run(run())
