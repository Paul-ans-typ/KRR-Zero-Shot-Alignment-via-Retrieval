import asyncio
import ollama

async def run():
    client = ollama.AsyncClient(host='http://ollama:11434')
    try:
        # Create with adapters
        resp = await client.create(
            model='test-model',
            from_='qwen2.5:7b-instruct',
            adapters={'eli5': '/adapters/eli5_simple.gguf'}
        )
        print("Response:", resp)
    except Exception as e:
        print("Error:", e)

asyncio.run(run())
