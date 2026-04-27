import asyncio
from ollama import AsyncClient

async def main():
    try:
        client = AsyncClient(host="http://[::1]:11434")
        resp = await client.chat(model="qwen2.5:7b-instruct", messages=[{"role": "user", "content": "hi"}])
        print("Success!")
    except Exception as e:
        print(f"Error: {type(e).__name__} - {e}")

asyncio.run(main())
