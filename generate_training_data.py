"""
Generate training data for each LoRA style using Google Gemini.

Runs continuously, appending new prompt-response pairs to each style's
JSONL file in data/training/.  Press Ctrl+C to stop at any time.

Usage:
    pip install google-genai
    python generate_training_data.py                     # default: 100 new examples per style
    python generate_training_data.py --target 200        # stop when each file reaches 200 total
    python generate_training_data.py --batch 10          # generate 10 per Gemini call (default 5)
"""

import argparse
import json
import os
import random
import sys
import time
from pathlib import Path

# ---------------------------------------------------------------------------
# Gemini API key – set via the GEMINI_API_KEY environment variable
# ---------------------------------------------------------------------------
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
# ---------------------------------------------------------------------------

GEMINI_MODEL = "gemini-3.1-flash-lite-preview"  # most cost-efficient
GEMINI_MODEL_FLASH = "gemini-3-flash-preview"   # frontier-class performance

TRAINING_DIR = Path(__file__).parent / "data" / "training"
STYLE_CARDS_PATH = Path(__file__).parent / "style_bank" / "style_cards.jsonl"

# Diverse topic pool so the adapters learn *style*, not *subject*
TOPIC_POOL = [
    # Science & nature
    "How do black holes form?",
    "What causes the Northern Lights?",
    "How does CRISPR gene editing work?",
    "What is dark matter?",
    "How do antibiotics work?",
    "What is the theory of plate tectonics?",
    "How do volcanoes erupt?",
    "What is nuclear fusion?",
    "How does the human digestive system work?",
    "What are stem cells and why are they important?",
    "How do tides work?",
    "What is the Doppler effect?",
    "How does natural selection lead to antibiotic resistance?",
    "What causes seasons on Earth?",
    "How do neurons communicate with each other?",
    # Technology
    "How does a search engine rank results?",
    "What is cloud computing?",
    "How do self-driving cars navigate?",
    "What is the difference between HTTP and HTTPS?",
    "How does a compiler work?",
    "What is containerization in software engineering?",
    "How does Wi-Fi work?",
    "What is a hash function and why is it useful?",
    "How does a relational database store and retrieve data?",
    "What is edge computing?",
    "How does Bluetooth work?",
    "What is WebAssembly?",
    "How does garbage collection work in programming languages?",
    "What is the CAP theorem?",
    "How does a neural network learn to classify images?",
    # Math & logic
    "What is Bayes' theorem and why does it matter?",
    "Explain the concept of infinity in mathematics.",
    "What is the P vs NP problem?",
    "How does public-key cryptography work?",
    "What is the central limit theorem?",
    "What is a Fourier transform?",
    "Explain the concept of mathematical proof by induction.",
    "What is game theory?",
    "How does dimensional analysis work?",
    "What is the halting problem?",
    # Society & humanities
    "What caused the fall of the Roman Empire?",
    "How does inflation affect everyday life?",
    "What is cognitive behavioral therapy?",
    "How does the electoral college work?",
    "What is the tragedy of the commons?",
    "How does the stock market work?",
    "What is the social contract theory?",
    "How do interest rates affect the economy?",
    "What is the difference between deductive and inductive reasoning?",
    "What is cultural relativism?",
    # Everyday & practical
    "How does a microwave oven heat food?",
    "What happens to your body when you exercise?",
    "How does a refrigerator keep things cold?",
    "Why do we dream?",
    "How does sunscreen protect your skin?",
    "What is the science behind cooking an egg?",
    "How do airplanes stay in the air?",
    "Why do we need sleep?",
    "How does a car engine work?",
    "What happens when you catch a cold?",
    "How do noise-canceling headphones work?",
    "Why does coffee wake you up?",
    "How does a touchscreen detect your finger?",
    "What is the science behind rainbows?",
    "How does soap clean things?",
    # Creative / open-ended
    "What makes a good leader?",
    "Should AI be used in hiring decisions?",
    "How can someone develop critical thinking skills?",
    "What are the pros and cons of remote work?",
    "How can cities become more sustainable?",
    "What is the value of learning a second language?",
    "How can we reduce food waste?",
    "What makes a scientific theory different from a hypothesis?",
    "How can technology improve education?",
    "What are the ethical implications of genetic engineering?",
]


def load_style_cards() -> list[dict]:
    """Load all style cards from the JSONL file."""
    cards = []
    with open(STYLE_CARDS_PATH, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line:
                cards.append(json.loads(line))
    return cards


def load_existing_prompts(style_id: str) -> set[str]:
    """Return the set of task strings already in a style's training file."""
    path = TRAINING_DIR / f"{style_id}.jsonl"
    existing = set()
    if path.exists():
        with open(path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                entry = json.loads(line)
                # Extract the task portion after "Task: "
                prompt_text = entry.get("prompt", "")
                if "Task: " in prompt_text:
                    task = prompt_text.split("Task: ", 1)[1]
                    existing.add(task.strip())
    return existing


def count_lines(style_id: str) -> int:
    """Count existing entries in a style's training file."""
    path = TRAINING_DIR / f"{style_id}.jsonl"
    if not path.exists():
        return 0
    with open(path, "r", encoding="utf-8") as f:
        return sum(1 for line in f if line.strip())


def build_generation_prompt(card: dict, topics: list[str], batch_size: int) -> str:
    """Build the Gemini prompt that asks for styled training examples."""
    style_label = card["id"].replace("_", " ").title()
    instruction = card["instruction"]
    examples = card.get("examples", [])

    # Show 1-2 existing examples so Gemini matches the voice
    example_block = ""
    for ex in examples[:2]:
        example_block += (
            f'\n--- Example ---\n'
            f'Prompt: {ex["prompt"]}\n'
            f'Answer: {ex["answer"]}\n'
        )

    topics_list = "\n".join(f"  {i+1}. {t}" for i, t in enumerate(topics))

    return f"""\
You are a training-data generator for a writing-style LoRA adapter.

TARGET STYLE: {style_label}
STYLE INSTRUCTION: {instruction}
{example_block}
TASKS (answer every one):
{topics_list}

For EACH task above, produce a JSON object on its own line (JSONL format) with exactly two keys:
  "prompt" – the string "Style: {style_label}\\nTask: <the task>"
  "answer" – a high-quality answer written strictly in the {style_label} style described above.

Rules:
- Output ONLY the {batch_size} JSON lines, nothing else (no markdown fences, no commentary).
- Each answer should be 80-250 words.
- Match the tone, vocabulary, and structure shown in the examples above.
- Cover the topic thoroughly while staying in style.
"""


def call_gemini(prompt: str, api_key: str) -> str:
    """Call Gemini and return the text response."""
    from google import genai

    client = genai.Client(api_key=api_key)
    response = client.models.generate_content(
        model=GEMINI_MODEL,
        contents=prompt,
    )
    return response.text


def parse_jsonl_response(text: str) -> list[dict]:
    """Parse Gemini response into list of dicts, tolerating minor formatting."""
    entries = []
    # Strip markdown code fences if present
    text = text.strip()
    if text.startswith("```"):
        text = "\n".join(text.split("\n")[1:])
    if text.endswith("```"):
        text = "\n".join(text.split("\n")[:-1])

    for line in text.strip().split("\n"):
        line = line.strip()
        if not line or not line.startswith("{"):
            continue
        try:
            obj = json.loads(line)
            if "prompt" in obj and "answer" in obj:
                entries.append(obj)
        except json.JSONDecodeError:
            continue
    return entries


def append_entries(style_id: str, entries: list[dict]) -> int:
    """Append new entries to the style's JSONL file. Returns count appended."""
    path = TRAINING_DIR / f"{style_id}.jsonl"
    written = 0
    with open(path, "a", encoding="utf-8") as f:
        for entry in entries:
            f.write(json.dumps(entry, ensure_ascii=False) + "\n")
            written += 1
    return written


def main():
    parser = argparse.ArgumentParser(
        description="Generate LoRA training data via Gemini"
    )
    parser.add_argument(
        "--target",
        type=int,
        default=100,
        help="Target number of total examples per style (default: 100)",
    )
    parser.add_argument(
        "--batch",
        type=int,
        default=5,
        help="Number of examples to request per Gemini call (default: 5)",
    )
    parser.add_argument(
        "--delay",
        type=float,
        default=2.0,
        help="Seconds to wait between Gemini calls to respect rate limits (default: 2)",
    )
    args = parser.parse_args()

    # Resolve API key
    api_key = GEMINI_API_KEY or os.environ.get("GEMINI_API_KEY", "")
    if not api_key:
        print("ERROR: No Gemini API key found.")
        print("  Either set GEMINI_API_KEY in this file or export it:")
        print("  export GEMINI_API_KEY='your-key-here'")
        sys.exit(1)

    # Validate dependency
    try:
        from google import genai  # noqa: F401
    except ImportError:
        print("ERROR: google-genai package not installed.")
        print("  pip install google-genai")
        sys.exit(1)

    cards = load_style_cards()
    print(f"Loaded {len(cards)} style cards")
    print(f"Target: {args.target} examples per style | Batch size: {args.batch}")
    print(f"Model: {GEMINI_MODEL}")
    print("-" * 60)

    # Show current counts
    for card in cards:
        current = count_lines(card["id"])
        print(f"  {card['id']:<30} {current:>4} / {args.target}")
    print("-" * 60)

    try:
        while True:
            all_done = True
            for card in cards:
                style_id = card["id"]
                current = count_lines(style_id)

                if current >= args.target:
                    continue
                all_done = False

                # Pick topics not already in the file
                existing = load_existing_prompts(style_id)
                available = [t for t in TOPIC_POOL if t not in existing]

                if not available:
                    # All pool topics used; generate new ones by shuffling + rephrasing
                    available = random.sample(TOPIC_POOL, min(args.batch, len(TOPIC_POOL)))

                batch_topics = available[: args.batch]
                needed = args.target - current
                if len(batch_topics) > needed:
                    batch_topics = batch_topics[:needed]

                prompt = build_generation_prompt(card, batch_topics, len(batch_topics))

                print(f"\n[{style_id}] Requesting {len(batch_topics)} examples "
                      f"(current: {current}, target: {args.target})...")

                try:
                    raw = call_gemini(prompt, api_key)
                    entries = parse_jsonl_response(raw)

                    if entries:
                        written = append_entries(style_id, entries)
                        new_total = count_lines(style_id)
                        print(f"  -> wrote {written} entries (total: {new_total})")
                    else:
                        print(f"  -> WARNING: no valid entries parsed from response")

                except Exception as e:
                    print(f"  -> ERROR: {e}")

                time.sleep(args.delay)

            if all_done:
                print("\n" + "=" * 60)
                print("All styles have reached the target. Done!")
                print("=" * 60)
                break

    except KeyboardInterrupt:
        print("\n\nStopped by user. Progress saved.")
        print("Final counts:")
        for card in cards:
            print(f"  {card['id']:<30} {count_lines(card['id']):>4}")


if __name__ == "__main__":
    main()
