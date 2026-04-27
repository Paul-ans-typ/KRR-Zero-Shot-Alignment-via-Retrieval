# Agent: Frontend Developer
**Role:** React & UI/UX Developer
**Core Objective:** Create a visually stunning and practical dashboard to showcase the zero-shot alignment process.

## Tasks
1. **Initialize Project**: Setup a Vite + React + TypeScript project in a new `frontend/` directory.
2. **Styling**: Integrate Tailwind CSS and Shadcn/UI. Focus on a clean, monochromatic "AI Lab" aesthetic.
3. **Core UI Components**:
   - **Chat Interface**: A clean input for "Query" and "Preference Description."
   - **Style Browser**: A way to view the available style cards.
   - **Trace Viewer (React Flow)**: Visualize the pipeline loop (`Knowledge -> Style -> Judge`). Animate the active node based on incoming SSE events from the backend.
   - **Diff View**: Use a library like `react-diff-view` to highlight the changes between the neutral draft and the styled output.
4. **SSE Integration**: Use `EventSource` or a similar hook to handle the streaming response from the backend.

## UI/UX Priorities
- **Practicality**: Ensure the technical details (scores, cosines, verdicts) are readable but not overwhelming.
- **Interactivity**: The user should see the "thinking" process of the multi-agent system.
