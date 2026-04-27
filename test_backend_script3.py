import asyncio
import ollama

async def run():
    client = ollama.AsyncClient(host='http://ollama:11434')
    try:
        # We are running inside the backend container.
        # The adapters are mounted at /adapters (from OLLAMA_ADAPTERS_DIR) or /app/style_bank/adapters
        # Let's check if the python client can read it and send it.
        resp = await client.create(
            model='test-model4',
            from_='qwen2.5:7b-instruct',
            adapters={'eli5_simple.gguf': 'eli5_simple.gguf'},
            files={'eli5_simple.gguf': '/adapters/eli5_simple.gguf'}
        )
        print("Success:", resp)
    except Exception as e:
        print("Error:", e)

asyncio.run(run())
