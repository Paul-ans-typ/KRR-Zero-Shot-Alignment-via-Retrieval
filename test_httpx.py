import httpx
import asyncio

async def run():
    payload = {
        "model": "test-model-5",  # In newest ollama API it's "model" not "name"
        "modelfile": "FROM qwen2.5:7b-instruct\nADAPTER /adapters/eli5_simple.gguf\n"
    }
    print("Trying payload:", payload)
    async with httpx.AsyncClient() as client:
        resp = await client.post('http://ollama:11434/api/create', json=payload)
        print(resp.status_code, resp.text)
        
    payload2 = {
        "name": "test-model-5",
        "modelfile": "FROM qwen2.5:7b-instruct\nADAPTER /adapters/eli5_simple.gguf\n"
    }
    print("Trying payload2:", payload2)
    async with httpx.AsyncClient() as client:
        resp = await client.post('http://ollama:11434/api/create', json=payload2)
        print(resp.status_code, resp.text)

asyncio.run(run())
