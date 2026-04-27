import httpx
import asyncio

async def run():
    async with httpx.AsyncClient(timeout=120.0) as client:
        resp = await client.post('http://localhost:8000/api/chat/stream', json={
            "query": "I am feeling really sad today and I don't know what to do.",
            "preference": "give me an empathetic, supportive, and kind response",
            "top_k": 3
        })
        print(resp.status_code)
        async for chunk in resp.aiter_text():
            print(chunk, end="")

asyncio.run(run())
