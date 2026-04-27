import { memo, useMemo, type CSSProperties } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  type Edge,
  type Node,
  type NodeProps,
  type NodeTypes,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Database,
  Palette,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';

import { cn } from '../lib/utils';

type KnownPipelineStep = 'idle' | 'retrieval' | 'draft' | 'revision' | 'final';
type PipelineStep = KnownPipelineStep | (string & {});

type StageStatus = 'idle' | 'active' | 'complete';
type StageKey = 'knowledge' | 'style' | 'judge';

type TechKind = 'default' | 'input' | 'output' | 'lora';
type TechSize = 'default' | 'narrow';

type HandleKey =
  | 'topIn'
  | 'bottomOut'
  | 'leftIn'
  | 'leftOut'
  | 'rightIn'
  | 'rightOut';

type StageNodeData = {
  label: string;
  sub: string;
  icon: LucideIcon;
  status: StageStatus;
};

type TechNodeData = {
  label: string;
  sub?: string;
  kind?: TechKind;
  size?: TechSize;
  visibleHandles?: HandleKey[];
};

type StageNode = Node<StageNodeData, 'stage'>;
type TechFlowNode = Node<TechNodeData, 'tech'>;
type PipelineNode = StageNode | TechFlowNode;

interface CanvasProps {
  activeStep: PipelineStep;
}

const GROUP_SIZE = {
  width: 320,
  height: 460,
} as const;

const GROUPS = [
  {
    key: 'knowledge',
    id: 'g_know',
    label: 'Knowledge Stage',
    sub: 'Qwen 2.5 7B (Retriever)',
    icon: Database,
    position: { x: 50, y: 50 },
  },
  {
    key: 'style',
    id: 'g_style',
    label: 'Style Stage',
    sub: 'Qwen 2.5 7B + LoRA (Aligner)',
    icon: Palette,
    position: { x: 420, y: 50 },
  },
  {
    key: 'judge',
    id: 'g_judge',
    label: 'Judge Stage',
    sub: 'Qwen 2.5 7B (Evaluator)',
    icon: ShieldCheck,
    position: { x: 790, y: 50 },
  },
] satisfies Array<{
  key: StageKey;
  id: string;
  label: string;
  sub: string;
  icon: LucideIcon;
  position: { x: number; y: number };
}>;

const HANDLE_ID = {
  topIn: 't-top',
  bottomOut: 's-bottom',
  leftIn: 't-left',
  leftOut: 's-left',
  rightIn: 't-right',
  rightOut: 's-right',
} as const satisfies Record<HandleKey, string>;

const HANDLE_DEFS: Array<{
  key: HandleKey;
  type: 'target' | 'source';
  position: Position;
  style?: CSSProperties;
}> = [
  { key: 'topIn', type: 'target', position: Position.Top },
  { key: 'bottomOut', type: 'source', position: Position.Bottom },
  {
    key: 'leftIn',
    type: 'target',
    position: Position.Left,
    style: { top: '50%' },
  },
  {
    key: 'leftOut',
    type: 'source',
    position: Position.Left,
    style: { top: '50%' },
  },
  {
    key: 'rightIn',
    type: 'target',
    position: Position.Right,
    style: { top: '50%' },
  },
  {
    key: 'rightOut',
    type: 'source',
    position: Position.Right,
    style: { top: '50%' },
  },
];

const H = HANDLE_ID;

const verticalMiddle: HandleKey[] = ['topIn', 'bottomOut'];

const getStageStatus = (
  activeStep: PipelineStep,
  stage: StageKey,
): StageStatus => {
  if (stage === 'knowledge') {
    if (activeStep === 'retrieval') return 'active';
    if (['draft', 'revision', 'final'].includes(activeStep)) return 'complete';
    return 'idle';
  }

  if (stage === 'style') {
    if (activeStep === 'draft' || activeStep === 'revision') return 'active';
    if (activeStep === 'final') return 'complete';
    return 'idle';
  }

  if (stage === 'judge') {
    if (activeStep === 'revision') return 'active';
    if (activeStep === 'final') return 'complete';
    return 'idle';
  }

  return 'idle';
};

const createStageNode = (
  group: (typeof GROUPS)[number],
  activeStep: PipelineStep,
): StageNode => ({
  id: group.id,
  type: 'stage',
  position: group.position,
  selectable: false,
  draggable: false,
  data: {
    label: group.label,
    sub: group.sub,
    icon: group.icon,
    status: getStageStatus(activeStep, group.key),
  },
});

const createTechNode = (
  id: string,
  parentId: string,
  position: { x: number; y: number },
  data: TechNodeData,
): TechFlowNode => ({
  id,
  type: 'tech',
  parentId,
  extent: 'parent',
  position,
  selectable: false,
  draggable: false,
  data,
});

const createVerticalEdge = (
  id: string,
  source: string,
  target: string,
  animated: boolean,
): Edge => ({
  id,
  source,
  target,
  sourceHandle: H.bottomOut,
  targetHandle: H.topIn,
  type: 'straight',
  animated,
});

const StageGroupNode = memo(({ data }: NodeProps<StageNode>) => {
  const Icon = data.icon;
  const isActive = data.status === 'active';
  const isComplete = data.status === 'complete';

  return (
    <div
      style={{
        width: GROUP_SIZE.width,
        height: GROUP_SIZE.height,
      }}
      className={cn(
        'pointer-events-none flex flex-col rounded-xl border-2 bg-background/60 shadow-sm backdrop-blur-md transition-all duration-500',
        isActive && 'border-primary shadow-primary/10',
        !isActive && !isComplete && 'border-border',
        isComplete && 'border-primary/40 bg-primary/[0.02]',
      )}
    >
      <div
        className={cn(
          'flex items-center justify-between rounded-t-[10px] border-b p-3',
          isActive
            ? 'border-primary/20 bg-primary/10'
            : 'border-border bg-muted/50',
        )}
      >
        <div className="flex items-center gap-2">
          <div
            className={cn(
              'rounded-md p-1.5',
              isActive && 'bg-primary text-primary-foreground',
              isComplete && !isActive && 'bg-primary/10 text-primary',
              !isActive && !isComplete && 'bg-muted text-muted-foreground',
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider">
              {data.label}
            </h3>
            <p className="text-[10px] text-muted-foreground">{data.sub}</p>
          </div>
        </div>

        {isActive && (
          <span className="relative mr-1 flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-primary" />
          </span>
        )}
      </div>
    </div>
  );
});

StageGroupNode.displayName = 'StageGroupNode';

const TechNode = memo(({ data }: NodeProps<TechFlowNode>) => {
  const kind = data.kind ?? 'default';
  const visibleHandles = new Set(data.visibleHandles ?? []);

  const widthClass =
    kind === 'lora'
      ? 'w-[110px]'
      : data.size === 'narrow'
        ? 'w-[130px]'
        : 'w-[260px]';

  return (
    <div
      className={cn(
        'pointer-events-auto flex flex-col items-center justify-center gap-1 rounded-lg border bg-background px-3 py-2.5 text-center text-[11px] font-medium shadow-sm transition-all',
        widthClass,
        kind === 'default' && 'border-border text-foreground',
        kind === 'input' &&
          'border-blue-500/30 bg-blue-500/5 text-blue-700 dark:text-blue-400',
        kind === 'output' &&
          'border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400',
        kind === 'lora' &&
          'border-dashed border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400',
      )}
    >
      {HANDLE_DEFS.map((handle) => (
        <Handle
          key={handle.key}
          id={HANDLE_ID[handle.key]}
          type={handle.type}
          position={handle.position}
          style={handle.style}
          className={cn(
            'h-1.5 w-1.5',
            !visibleHandles.has(handle.key) && 'opacity-0',
          )}
        />
      ))}

      <div className="flex items-center justify-center gap-1.5">
        {data.label}
      </div>

      {data.sub && (
        <p className="whitespace-pre-wrap text-[9px] leading-tight opacity-70">
          {data.sub}
        </p>
      )}
    </div>
  );
});

TechNode.displayName = 'TechNode';

const nodeTypes = {
  stage: StageGroupNode,
  tech: TechNode,
} satisfies NodeTypes;

export const Canvas = ({ activeStep }: CanvasProps) => {
  const pipelineNodes: PipelineNode[] = useMemo(() => {
    const groupNodes = GROUPS.map((group) =>
      createStageNode(group, activeStep),
    );

    const techNodes: TechFlowNode[] = [
      // Knowledge Stage
      createTechNode('k_in', 'g_know', { x: 30, y: 70 }, {
        label: 'Query + Context',
        sub: 'Retrieval results text',
        kind: 'input',
        visibleHandles: ['bottomOut'],
      }),
      createTechNode('k_emb', 'g_know', { x: 30, y: 140 }, {
        label: 'Token Embeddings',
        sub: 'BPE + RoPE Encoding',
        visibleHandles: verticalMiddle,
      }),
      createTechNode('k_attn', 'g_know', { x: 30, y: 210 }, {
        label: 'Transformer Blocks (×28)',
        sub: 'Masked Self-Attention + KV Cache\nSwiGLU FFN',
        visibleHandles: verticalMiddle,
      }),
      createTechNode('k_head', 'g_know', { x: 30, y: 300 }, {
        label: 'LM Head',
        sub: 'Next Token Logits',
        visibleHandles: verticalMiddle,
      }),
      createTechNode('k_out', 'g_know', { x: 30, y: 380 }, {
        label: 'Neutral Draft',
        sub: 'Raw factual answer',
        kind: 'output',
        visibleHandles: ['topIn', 'rightOut'],
      }),

      // Style Stage
      createTechNode('s_in', 'g_style', { x: 30, y: 70 }, {
        label: 'Draft + Style Prompt',
        sub: 'Includes system constraints',
        kind: 'input',
        visibleHandles: ['topIn', 'leftIn', 'bottomOut'],
      }),
      createTechNode('s_emb', 'g_style', { x: 30, y: 140 }, {
        label: 'Token Embeddings',
        sub: 'BPE + RoPE Encoding',
        visibleHandles: verticalMiddle,
      }),
      createTechNode('s_attn', 'g_style', { x: 30, y: 210 }, {
        label: 'Transformer (×28)',
        sub: 'Self-Attention + KV Cache\nSwiGLU FFN',
        size: 'narrow',
        visibleHandles: ['topIn', 'bottomOut', 'rightIn'],
      }),
      createTechNode('s_lora', 'g_style', { x: 180, y: 210 }, {
        label: 'LoRA Adapters',
        sub: 'ΔW = A × B\nInjects into Q/V',
        kind: 'lora',
        visibleHandles: ['leftOut'],
      }),
      createTechNode('s_head', 'g_style', { x: 30, y: 300 }, {
        label: 'LM Head',
        sub: 'Next Token Logits',
        visibleHandles: verticalMiddle,
      }),
      createTechNode('s_out', 'g_style', { x: 30, y: 380 }, {
        label: 'Styled Draft',
        sub: 'Aligned to preferences',
        kind: 'output',
        visibleHandles: ['topIn', 'rightOut'],
      }),

      // Judge Stage
      createTechNode('j_in', 'g_judge', { x: 30, y: 70 }, {
        label: 'Styled Draft',
        sub: 'With alignment rubric',
        kind: 'input',
        visibleHandles: ['leftIn', 'bottomOut'],
      }),
      createTechNode('j_emb', 'g_judge', { x: 30, y: 140 }, {
        label: 'Token Embeddings',
        sub: 'BPE + RoPE Encoding',
        visibleHandles: verticalMiddle,
      }),
      createTechNode('j_attn', 'g_judge', { x: 30, y: 210 }, {
        label: 'Transformer Blocks (×28)',
        sub: 'Masked Self-Attention + KV Cache\nSwiGLU FFN',
        visibleHandles: verticalMiddle,
      }),
      createTechNode('j_head', 'g_judge', { x: 30, y: 300 }, {
        label: 'LM Head',
        sub: 'Next Token Logits',
        visibleHandles: verticalMiddle,
      }),
      createTechNode('j_out', 'g_judge', { x: 30, y: 380 }, {
        label: 'Verdict',
        sub: 'Action (Accept/Reject) & Score',
        kind: 'output',
        visibleHandles: ['topIn', 'bottomOut'],
      }),
    ];

    return [...groupNodes, ...techNodes];
  }, [activeStep]);

  const pipelineEdges: Edge[] = useMemo(() => {
    const knowledgeActive = activeStep === 'retrieval';
    const styleActive = activeStep === 'draft' || activeStep === 'revision';
    const judgeActive = activeStep === 'revision';

    return [
      // Knowledge internal model flow
      createVerticalEdge('ke1', 'k_in', 'k_emb', knowledgeActive),
      createVerticalEdge('ke2', 'k_emb', 'k_attn', knowledgeActive),
      createVerticalEdge('ke3', 'k_attn', 'k_head', knowledgeActive),
      createVerticalEdge('ke4', 'k_head', 'k_out', knowledgeActive),

      // Style internal model flow
      createVerticalEdge('se1', 's_in', 's_emb', styleActive),
      createVerticalEdge('se2', 's_emb', 's_attn', styleActive),
      {
        id: 'se_lora',
        source: 's_lora',
        target: 's_attn',
        sourceHandle: H.leftOut,
        targetHandle: H.rightIn,
        type: 'straight',
        animated: styleActive,
        style: {
          stroke: '#f59e0b',
          strokeWidth: 2,
        },
      },
      createVerticalEdge('se3', 's_attn', 's_head', styleActive),
      createVerticalEdge('se4', 's_head', 's_out', styleActive),

      // Judge internal model flow
      createVerticalEdge('je1', 'j_in', 'j_emb', judgeActive),
      createVerticalEdge('je2', 'j_emb', 'j_attn', judgeActive),
      createVerticalEdge('je3', 'j_attn', 'j_head', judgeActive),
      createVerticalEdge('je4', 'j_head', 'j_out', judgeActive),

      // Cross-stage pipeline flow
      {
        id: 'p1',
        source: 'k_out',
        target: 's_in',
        sourceHandle: H.rightOut,
        targetHandle: H.leftIn,
        type: 'smoothstep',
        animated: activeStep === 'draft',
        style: {
          strokeWidth: 2,
        },
      },
      {
        id: 'p2',
        source: 's_out',
        target: 'j_in',
        sourceHandle: H.rightOut,
        targetHandle: H.leftIn,
        type: 'smoothstep',
        animated: activeStep === 'revision',
        style: {
          strokeWidth: 2,
        },
      },
      {
        id: 'p3',
        source: 'j_out',
        target: 's_in',
        sourceHandle: H.bottomOut,
        targetHandle: H.topIn,
        type: 'smoothstep',
        label: 'Revision Loop (Reject)',
        animated: activeStep === 'revision',
        style: {
          stroke: '#ef4444',
          strokeDasharray: '5,5',
          strokeWidth: 2,
        },
        labelBgStyle: {
          fill: 'var(--color-background, hsl(var(--background)))',
          fillOpacity: 0.95,
        },
        labelStyle: {
          fill: '#ef4444',
          fontSize: 10,
          fontWeight: 700,
        },
      },
    ];
  }, [activeStep]);

  return (
    <div className="relative flex h-full min-h-[260px] flex-1 flex-col bg-muted/10 md:min-h-0">
      <ReactFlow
        nodes={pipelineNodes}
        edges={pipelineEdges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.08 }}
        minZoom={0.2}
        maxZoom={1.5}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={24} />
        <Controls showInteractive={false} position="bottom-right" />
      </ReactFlow>
    </div>
  );
};