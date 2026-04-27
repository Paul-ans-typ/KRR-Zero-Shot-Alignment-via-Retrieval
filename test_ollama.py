import ollama
import asyncio
async def run():
    client = ollama.AsyncClient(host="http://localhost:11434")
    try:
        resp = await client.create(model='test-model', modelfile='FROM qwen2.5:7b-instruct\nADAPTER /adapters/eli5_simple.gguf\n')
        print("Success!")
    except Exception as e:
        print("Error:", e)

asyncio.run(run())