/**
 * Mapas mentais do ORBE — regra pura, sem React, banco ou navegador.
 *
 * Um mapa é um plano com **nós** (texto, posição, cor, nota e um vínculo
 * opcional com um registro do ORBE) e **fios** com rótulo entre eles. O grafo
 * de conhecimento mostra o que já está ligado; o mapa mental serve para pensar
 * e organizar ideias — inclusive as que ainda não viraram registro.
 *
 * Decisões que explicam o resto:
 *   · `nodes[0]` é a raiz. Não existe campo `rootId` para dessincronizar;
 *     `organize` espalha os anéis a partir dela e `removeNode` promove o
 *     próximo nó.
 *   · Coordenadas são do plano, não da tela. Zoom e deslocamento vivem na tela.
 *   · Toda função devolve um mapa novo — ou o **mesmo objeto** quando nada
 *     mudaria. Quem grava compara identidade para não criar passo vazio de
 *     desfazer.
 *   · O fio não tem direção: `linkNodes` recusa o par nos dois sentidos.
 */
import type { ID } from '@/types';

export type MindMapRefType = 'note' | 'task' | 'project' | 'subject' | 'assignment' | 'event' | 'habit' | 'library';

export interface MindMapRef {
  type: MindMapRefType;
  id: ID;
  label: string;
}

export interface MindMapNode {
  id: ID;
  text: string;
  x: number;
  y: number;
  color: string;
  note?: string;
  ref?: MindMapRef | null;
}

export interface MindMapEdge {
  id: ID;
  from: ID;
  to: ID;
  label?: string;
}

export interface MindMap {
  id: ID;
  name: string;
  description: string;
  nodes: MindMapNode[];
  edges: MindMapEdge[];
  createdAt: string;
  updatedAt: string;
}

export interface MindMapPoint {
  x: number;
  y: number;
}

/** Paleta dos nós: tons que funcionam nos temas claros e escuros do ORBE. */
export const MIND_MAP_COLORS = ['#34d399', '#60a5fa', '#f59e0b', '#f472b6', '#a78bfa', '#22d3ee', '#fb7185', '#94a3b8'] as const;

export const NODE_SIZE = { width: 184, height: 60 } as const;
export const RING_STEP = 240;
export const MAX_NODE_TEXT = 90;
export const MAX_EDGE_LABEL = 40;
export const MAX_NOTE = 400;
export const MAX_MAP_NAME = 80;

export const MIND_MAP_REF_LABEL: Record<MindMapRefType, string> = {
  note: 'Anotação',
  task: 'Tarefa',
  project: 'Projeto',
  subject: 'Disciplina',
  assignment: 'Trabalho',
  event: 'Compromisso',
  habit: 'Hábito',
  library: 'Biblioteca',
};

export const MIND_MAP_REF_TYPES: MindMapRefType[] = ['note', 'task', 'project', 'subject', 'assignment', 'event', 'habit', 'library'];

/** Rota do ORBE para abrir o registro vinculado a um nó. */
export function routeForRef(ref: MindMapRef): string {
  switch (ref.type) {
    case 'note': return `/anotacoes?note=${encodeURIComponent(ref.id)}`;
    case 'task': return '/tarefas';
    case 'project': return '/projetos';
    case 'subject': return '/estudos';
    case 'assignment': return '/trabalhos';
    case 'event': return '/agenda';
    case 'habit': return '/habitos';
    case 'library': return `/biblioteca?item=${encodeURIComponent(ref.id)}`;
    default: return '/';
  }
}

function newId(prefix: string): string {
  const random = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${random}`;
}

const now = () => new Date().toISOString();

function cleanText(value: string): string {
  return value.trim().slice(0, MAX_NODE_TEXT) || 'Sem título';
}

function touched(map: MindMap, change: Partial<MindMap>): MindMap {
  return { ...map, ...change, updatedAt: now() };
}

export function createNode(text: string, at: MindMapPoint, extra: Partial<MindMapNode> = {}): MindMapNode {
  const color = extra.color && (MIND_MAP_COLORS as readonly string[]).includes(extra.color) ? extra.color : MIND_MAP_COLORS[0];
  return {
    id: newId('no'),
    text: cleanText(text),
    x: Math.round(at.x),
    y: Math.round(at.y),
    color,
    ...(extra.note !== undefined ? { note: extra.note.slice(0, MAX_NOTE) } : {}),
    ...(extra.ref ? { ref: extra.ref } : {}),
  };
}

export function createEdge(from: ID, to: ID, label = ''): MindMapEdge {
  return { id: newId('fio'), from, to, label: label.trim().slice(0, MAX_EDGE_LABEL) };
}

/** Mapa novo já com a ideia central no meio do plano. */
export function newMindMap(name: string, centralIdea = 'Ideia central'): MindMap {
  const stamp = now();
  return {
    id: newId('mapa'),
    name: name.trim().slice(0, MAX_MAP_NAME) || 'Mapa sem nome',
    description: '',
    nodes: [createNode(centralIdea, { x: 0, y: 0 })],
    edges: [],
    createdAt: stamp,
    updatedAt: stamp,
  };
}

export const rootOf = (map: MindMap): MindMapNode | null => map.nodes[0] ?? null;

export const nodeById = (map: MindMap, id: ID | null | undefined): MindMapNode | null =>
  (id ? map.nodes.find((node) => node.id === id) ?? null : null);

export interface EdgeView {
  node: MindMapNode;
  label: string;
  edge: MindMapEdge;
}

/** Fios que encostam num nó, com o nó do outro lado. */
export function edgesOf(map: MindMap, id: ID): EdgeView[] {
  const out: EdgeView[] = [];
  for (const edge of map.edges) {
    const otherId = edge.from === id ? edge.to : edge.to === id ? edge.from : null;
    if (!otherId) continue;
    const node = map.nodes.find((item) => item.id === otherId);
    if (node) out.push({ node, label: edge.label ?? '', edge });
  }
  return out;
}

export const neighborsOf = (map: MindMap, id: ID): MindMapNode[] => edgesOf(map, id).map((view) => view.node);

/** Acrescenta um nó e, quando há pai, o fio que o pendura nele. */
export function addNode(map: MindMap, text: string, at: MindMapPoint, parentId: ID | null = null, extra: Partial<MindMapNode> = {}): MindMap {
  const node = createNode(text, at, extra);
  const parent = nodeById(map, parentId);
  return touched(map, {
    nodes: [...map.nodes, node],
    edges: parent ? [...map.edges, createEdge(parent.id, node.id)] : map.edges,
  });
}

/** Liga dois nós. Devolve o mesmo mapa se o par já existe (em qualquer sentido) ou é inválido. */
export function linkNodes(map: MindMap, from: ID, to: ID, label = ''): MindMap {
  if (from === to) return map;
  if (!nodeById(map, from) || !nodeById(map, to)) return map;
  const exists = map.edges.some((edge) => (edge.from === from && edge.to === to) || (edge.from === to && edge.to === from));
  if (exists) return map;
  return touched(map, { edges: [...map.edges, createEdge(from, to, label)] });
}

export function labelEdge(map: MindMap, edgeId: ID, label: string): MindMap {
  const clean = label.trim().slice(0, MAX_EDGE_LABEL);
  const edge = map.edges.find((item) => item.id === edgeId);
  if (!edge || (edge.label ?? '') === clean) return map;
  return touched(map, { edges: map.edges.map((item) => (item.id === edgeId ? { ...item, label: clean } : item)) });
}

export function unlinkNodes(map: MindMap, edgeId: ID): MindMap {
  const remaining = map.edges.filter((item) => item.id !== edgeId);
  return remaining.length === map.edges.length ? map : touched(map, { edges: remaining });
}

export function moveNode(map: MindMap, id: ID, to: MindMapPoint): MindMap {
  const node = nodeById(map, id);
  if (!node) return map;
  const x = Math.round(to.x);
  const y = Math.round(to.y);
  if (node.x === x && node.y === y) return map;
  return touched(map, { nodes: map.nodes.map((item) => (item.id === id ? { ...item, x, y } : item)) });
}

export type MindMapNodePatch = Partial<Pick<MindMapNode, 'text' | 'color' | 'note' | 'ref'>>;

export function editNode(map: MindMap, id: ID, patch: MindMapNodePatch): MindMap {
  const node = nodeById(map, id);
  if (!node) return map;
  const next: MindMapNode = {
    ...node,
    ...(patch.text !== undefined ? { text: cleanText(patch.text) } : {}),
    ...(patch.color !== undefined && (MIND_MAP_COLORS as readonly string[]).includes(patch.color) ? { color: patch.color } : {}),
    ...(patch.note !== undefined ? { note: patch.note.slice(0, MAX_NOTE) } : {}),
    ...(patch.ref !== undefined ? { ref: patch.ref } : {}),
  };
  const sameRef = (node.ref?.type ?? '') === (next.ref?.type ?? '') && (node.ref?.id ?? '') === (next.ref?.id ?? '') && (node.ref?.label ?? '') === (next.ref?.label ?? '');
  if (next.text === node.text && next.color === node.color && (next.note ?? '') === (node.note ?? '') && sameRef) return map;
  return touched(map, { nodes: map.nodes.map((item) => (item.id === id ? next : item)) });
}

/** Remove o nó e os fios que encostavam nele; a raiz passa para o próximo nó. */
export function removeNode(map: MindMap, id: ID): MindMap {
  if (!nodeById(map, id)) return map;
  return touched(map, {
    nodes: map.nodes.filter((node) => node.id !== id),
    edges: map.edges.filter((edge) => edge.from !== id && edge.to !== id),
  });
}

export function renameMindMap(map: MindMap, name: string, description?: string): MindMap {
  const clean = name.trim().slice(0, MAX_MAP_NAME);
  const nextDescription = description === undefined ? map.description : description.slice(0, 200);
  if (!clean || (clean === map.name && nextDescription === map.description)) return map;
  return touched(map, { name: clean, description: nextDescription });
}

/**
 * Organiza os nós em anéis elípticos a partir da raiz (busca em largura).
 * Quem não tem caminho até a raiz vai para uma fileira abaixo, à vista.
 */
export function organizeMindMap(map: MindMap): MindMap {
  const root = rootOf(map);
  if (!root || map.nodes.length < 2) return map;
  const positions = new Map<ID, MindMapPoint>([[root.id, { x: 0, y: 0 }]]);
  let level = [root.id];
  let ring = 1;
  while (level.length) {
    const next: ID[] = [];
    for (const id of level) {
      for (const neighbor of neighborsOf(map, id)) {
        if (positions.has(neighbor.id)) continue;
        positions.set(neighbor.id, { x: 0, y: 0 });
        next.push(neighbor.id);
      }
    }
    next.forEach((id, index) => {
      const angle = (index / next.length) * Math.PI * 2 - Math.PI / 2;
      positions.set(id, {
        x: Math.round(Math.cos(angle) * RING_STEP * ring),
        y: Math.round(Math.sin(angle) * RING_STEP * ring * 0.68),
      });
    });
    level = next;
    ring += 1;
  }
  const loose = map.nodes.filter((node) => !positions.has(node.id));
  loose.forEach((node, index) => positions.set(node.id, {
    x: Math.round((index - (loose.length - 1) / 2) * (NODE_SIZE.width + 46)),
    y: Math.round(RING_STEP * ring * 0.68),
  }));
  const moved = map.nodes.some((node) => {
    const point = positions.get(node.id);
    return point ? point.x !== node.x || point.y !== node.y : false;
  });
  if (!moved) return map;
  return touched(map, {
    nodes: map.nodes.map((node) => {
      const point = positions.get(node.id);
      return point ? { ...node, x: point.x, y: point.y } : node;
    }),
  });
}

export interface MindMapLimits { minX: number; minY: number; maxX: number; maxY: number }

/** Retângulo que envolve todos os nós (para enquadrar a tela e gerar o PNG). */
export function mapLimits(map: MindMap): MindMapLimits {
  if (!map.nodes.length) return { minX: 0, minY: 0, maxX: 1, maxY: 1 };
  const halfW = NODE_SIZE.width / 2;
  const halfH = NODE_SIZE.height / 2;
  return map.nodes.reduce(
    (acc, node) => ({
      minX: Math.min(acc.minX, node.x - halfW),
      minY: Math.min(acc.minY, node.y - halfH),
      maxX: Math.max(acc.maxX, node.x + halfW),
      maxY: Math.max(acc.maxY, node.y + halfH),
    }),
    { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
  );
}

/** O mapa em Markdown: títulos e lista hierárquica a partir da raiz. */
export function outlineMindMap(map: MindMap): string {
  const lines: string[] = [`# ${map.name}`];
  if (map.description) lines.push('', map.description);
  lines.push('');
  const seen = new Set<ID>();
  const walk = (id: ID, depth: number, viaLabel: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    const node = nodeById(map, id);
    if (!node) return;
    const label = viaLabel ? ` (${viaLabel})` : '';
    const ref = node.ref ? ` — ${MIND_MAP_REF_LABEL[node.ref.type]}: ${node.ref.label}` : '';
    const note = node.note ? `: ${node.note}` : '';
    lines.push(`${'  '.repeat(depth)}- ${node.text}${label}${ref}${note}`);
    for (const view of edgesOf(map, id)) walk(view.node.id, depth + 1, view.label);
  };
  const root = rootOf(map);
  if (root) walk(root.id, 0, '');
  // Nós sem caminho desde a raiz (ciclos ou soltos) entram no nível zero.
  for (const node of map.nodes) walk(node.id, 0, '');
  return `${lines.join('\n')}\n`;
}

export function summaryOfMindMap(map: MindMap) {
  return {
    nodes: map.nodes.length,
    edges: map.edges.length,
    linked: map.nodes.filter((node) => Boolean(node.ref)).length,
  };
}

/** Nome de arquivo sem acento e sem espaços. */
export function mindMapFileName(map: MindMap, extension: string): string {
  const slug = map.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase().replace(/^-+|-+$/g, '') || 'sem-nome';
  return `orbe-mapa-${slug}.${extension}`;
}

/** Busca por nome de mapa, texto de nó, nota ou rótulo de vínculo. */
export function searchMindMaps(maps: MindMap[], query: string): MindMap[] {
  const term = query.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (!term) return maps;
  return maps.filter((map) => {
    const hay = [map.name, map.description, ...map.nodes.map((node) => `${node.text} ${node.note ?? ''} ${node.ref?.label ?? ''}`)]
      .join(' ')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return hay.includes(term);
  });
}

/** Normaliza um mapa vindo do banco ou de backup antigo, sem confiar no formato. */
export function normalizeMindMap(raw: unknown): MindMap | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Partial<MindMap>;
  if (typeof value.id !== 'string' || typeof value.name !== 'string') return null;
  const nodes = Array.isArray(value.nodes)
    ? value.nodes
        .filter((node): node is MindMapNode => Boolean(node) && typeof (node as MindMapNode).id === 'string')
        .map((node) => ({
          id: node.id,
          text: cleanText(String(node.text ?? '')),
          x: Number.isFinite(Number(node.x)) ? Math.round(Number(node.x)) : 0,
          y: Number.isFinite(Number(node.y)) ? Math.round(Number(node.y)) : 0,
          color: (MIND_MAP_COLORS as readonly string[]).includes(node.color) ? node.color : MIND_MAP_COLORS[0],
          ...(node.note ? { note: String(node.note).slice(0, MAX_NOTE) } : {}),
          ...(node.ref && MIND_MAP_REF_TYPES.includes(node.ref.type) ? { ref: { type: node.ref.type, id: String(node.ref.id), label: String(node.ref.label ?? '') } } : {}),
        }))
    : [];
  const ids = new Set(nodes.map((node) => node.id));
  const edges = Array.isArray(value.edges)
    ? value.edges
        .filter((edge): edge is MindMapEdge => Boolean(edge) && typeof edge.id === 'string' && ids.has(edge.from) && ids.has(edge.to) && edge.from !== edge.to)
        .map((edge) => ({ id: edge.id, from: edge.from, to: edge.to, label: String(edge.label ?? '').slice(0, MAX_EDGE_LABEL) }))
    : [];
  const stamp = now();
  return {
    id: value.id,
    name: value.name.trim().slice(0, MAX_MAP_NAME) || 'Mapa sem nome',
    description: String(value.description ?? '').slice(0, 200),
    nodes,
    edges,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : stamp,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : stamp,
  };
}
