# Research Findings: Modern AI Dashboard & Pipeline Best Practices (2025-2026)

This document serves as a reference for all agents working on the Zero-Shot Alignment project. It synthesizes current industry standards and academic findings for multi-agent LLM systems.

## 1. Architectural Patterns (Backend/FastAPI)
- **Typed SSE Envelopes**: Streaming should use Server-Sent Events (SSE) with distinct event types to provide "Glass Box" transparency.
  - `event: retrieval_complete`
  - `event: draft_generated`
  - `event: revision_step` (emitted for every Style -> Judge loop)
  - `event: final_output`
- **Async-First**: All LLM and I/O operations must be non-blocking.
- **Trace Persistence**: Every pipeline execution must be saved as a JSON trace to allow for later debugging and metric calculation.

## 2. UI/UX Design Patterns (Frontend/React)
- **Structured Observability**: Transition away from simple "typing" bubbles. Show the internal logic.
- **React Flow Visualization**: Use a node-based graph to show the handoff between Knowledge, Style, and Judge agents. Update node states (active, success, error) in real-time.
- **The "Artifacts" Layout (Claude-style)**:
  - **Left Pane**: Chat/Input controls.
  - **Right Pane**: Persistent workspace showing the evolution of the draft into the styled response.
- **Side-by-Side Diffing**: Use unified or split diffs to show exactly how the Style LLM modified the Knowledge draft.
- **Perplexity-style Citations**: Surface the "grounding" facts used in the Knowledge draft.

## 3. Metrics & Evaluation (from CollabEval, MAJ-EVAL, ZeroStylus 2025)
- **Style Adherence (Tri-Axial)**: Evaluate based on:
  1. **Syntax**: Does the sentence structure match the target?
  2. **Lexicon**: Is the vocabulary appropriate?
  3. **Tone**: Is the "voice" consistent?
- **Content Preservation (CP)**: Crucial metric. Measure the delta in factual claims between the Neutral Draft and the Styled Output to detect hallucinations.
- **Judge Consensus**: If using a panel of judges, track the convergence of their scores.

## 4. Coding Style Guide

### Python (3.13+)
- **Generics**: Use PEP 695 syntax: `def process[T](data: T) -> T:`.
- **Typing**: Strict type hinting for all function signatures. Use `Annotated` for documentation.
- **Tooling**: **Ruff** for linting/formatting. `pathlib` for all file operations.

### React (v19+)
- **React Compiler**: Avoid manual memoization (`useMemo`, `useCallback`).
- **Server Actions**: Use `'use server'` for mutations.
- **Streaming**: Use the `use()` hook to resolve streaming promises directly in components.
- **CSS**: Tailwind CSS for all styling; Shadcn/UI for consistent primitives.
