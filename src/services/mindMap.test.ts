import { describe, expect, it } from 'vitest';
import {
  MIND_MAP_COLORS, addNode, createEdge, editNode, edgesOf, labelEdge, linkNodes, mapLimits, mindMapFileName,
  moveNode, newMindMap, nodeById, normalizeMindMap, organizeMindMap, outlineMindMap, removeNode, renameMindMap,
  rootOf, routeForRef, searchMindMaps, summaryOfMindMap, unlinkNodes,
} from './mindMap';

describe('mapas mentais — regra pura', () => {
  it('nasce com uma ideia central que é a raiz', () => {
    const map = newMindMap('  Projeto de vida  ', 'Objetivo');
    expect(map.name).toBe('Projeto de vida');
    expect(map.nodes).toHaveLength(1);
    expect(rootOf(map)?.text).toBe('Objetivo');
    expect(newMindMap('').name).toBe('Mapa sem nome');
  });

  it('acrescenta ramos já ligados ao pai e recusa ligações repetidas ou inválidas', () => {
    const map = newMindMap('Estudos', 'Semestre');
    const root = rootOf(map)!;
    const withChild = addNode(map, 'Cálculo', { x: 200, y: 80 }, root.id);
    const child = withChild.nodes[1]!;
    expect(withChild.edges).toHaveLength(1);
    expect(withChild.edges[0]!).toMatchObject({ from: root.id, to: child.id });

    expect(linkNodes(withChild, root.id, child.id)).toBe(withChild);
    expect(linkNodes(withChild, child.id, root.id)).toBe(withChild);
    expect(linkNodes(withChild, root.id, root.id)).toBe(withChild);
    expect(linkNodes(withChild, root.id, 'nao-existe')).toBe(withChild);

    const withSecond = addNode(withChild, 'Física', { x: 200, y: 180 });
    expect(withSecond.edges).toHaveLength(1);
    const linked = linkNodes(withSecond, root.id, withSecond.nodes[2]!.id, 'prova');
    expect(linked.edges).toHaveLength(2);
    expect(linked.edges[1]!.label).toBe('prova');
    expect(edgesOf(linked, root.id)).toHaveLength(2);
    expect(edgesOf(linked, child.id)[0]!.node.id).toBe(root.id);
  });

  it('devolve o mesmo objeto quando nada mudaria (sem passo vazio de desfazer)', () => {
    const base = newMindMap('M', 'Raiz');
    const root = rootOf(base)!;
    const map = addNode(base, 'Filho', { x: 100, y: 0 }, root.id);
    const child = map.nodes[1]!;
    expect(map.edges).toHaveLength(1);
    expect(map.edges[0]!.label).toBe('');
    expect(moveNode(map, child.id, { x: child.x, y: child.y })).toBe(map);
    expect(moveNode(map, 'nao-existe', { x: 1, y: 1 })).toBe(map);
    expect(editNode(map, child.id, { text: child.text })).toBe(map);
    expect(editNode(map, child.id, { color: '#000000' })).toBe(map);
    expect(renameMindMap(map, map.name)).toBe(map);
    expect(unlinkNodes(map, 'nao-existe')).toBe(map);
    const single = newMindMap('Só raiz');
    expect(organizeMindMap(single)).toBe(single);
    expect(labelEdge(map, map.edges[0]!.id, '')).toBe(map);
    expect(moveNode(map, root.id, { x: 10, y: -5 }).nodes[0]!).toMatchObject({ x: 10, y: -5 });
  });

  it('edita texto, cor, nota e vínculo sem aceitar cor fora da paleta', () => {
    const map = newMindMap('M', 'Raiz');
    const id = rootOf(map)!.id;
    const edited = editNode(map, id, { text: '  Nova raiz  ', color: MIND_MAP_COLORS[3], note: 'lembrar disso', ref: { type: 'project', id: 'p1', label: 'App' } });
    expect(nodeById(edited, id)).toMatchObject({ text: 'Nova raiz', color: MIND_MAP_COLORS[3], note: 'lembrar disso', ref: { type: 'project', id: 'p1', label: 'App' } });
    expect(editNode(edited, id, { text: '   ' }).nodes[0]!.text).toBe('Sem título');
    expect(editNode(edited, id, { color: '#000000' }).nodes[0]!.color).toBe(MIND_MAP_COLORS[3]);
    const unlinked = editNode(edited, id, { ref: null });
    expect(unlinked.nodes[0]!.ref).toBeNull();
    expect(editNode(unlinked, id, { ref: null })).toBe(unlinked);
  });

  it('remover nó leva os fios junto e promove o próximo nó a raiz', () => {
    let map = newMindMap('M', 'Raiz');
    map = addNode(map, 'A', { x: 200, y: 0 }, rootOf(map)!.id);
    map = addNode(map, 'B', { x: 0, y: 200 }, rootOf(map)!.id);
    const rootId = rootOf(map)!.id;
    const after = removeNode(map, rootId);
    expect(after.nodes.map((n) => n.text)).toEqual(['A', 'B']);
    expect(after.edges).toHaveLength(0);
    expect(rootOf(after)?.text).toBe('A');
    expect(removeNode(map, 'nao-existe')).toBe(map);
  });

  it('rotula e desliga fios', () => {
    let map = newMindMap('M', 'Raiz');
    const root = rootOf(map)!;
    map = addNode(map, 'A', { x: 200, y: 0 }, root.id);
    const edgeId = map.edges[0]!.id;
    const labelled = labelEdge(map, edgeId, '  depende de  ');
    expect(labelled.edges[0]!.label).toBe('depende de');
    expect(labelEdge(labelled, edgeId, 'depende de')).toBe(labelled);
    expect(unlinkNodes(labelled, edgeId).edges).toHaveLength(0);
  });

  it('organiza em anéis elípticos e deixa os soltos visíveis numa fileira', () => {
    let map = newMindMap('M', 'Raiz');
    const root = rootOf(map)!;
    map = addNode(map, 'A', { x: 999, y: 999 }, root.id);
    map = addNode(map, 'B', { x: -500, y: 40 }, root.id);
    map = addNode(map, 'C', { x: 999, y: -999 }, map.nodes[1]!.id);
    map = addNode(map, 'Solta', { x: 5, y: 5 });
    const organized = organizeMindMap(map);
    const byText = (text: string) => organized.nodes.find((n) => n.text === text)!;
    expect(byText('Raiz')).toMatchObject({ x: 0, y: 0 });
    expect(byText('A').y).toBeLessThan(0);
    expect(byText('B').y).toBeGreaterThan(0);
    expect(Math.abs(byText('B').x)).toBeLessThan(1);
    expect(byText('C').x).toBe(0);
    expect(byText('C').y).toBeLessThan(byText('A').y);
    expect(byText('Solta').y).toBeGreaterThan(0);
    expect(byText('Solta').y).not.toBe(byText('C').y);
    expect(organizeMindMap(organized)).toBe(organized);
  });

  it('gera contorno Markdown com rótulos, vínculo e nota, sem repetir ciclos', () => {
    let map = newMindMap('Plano', 'App ORBE');
    map = renameMindMap(map, 'Plano', 'Descrição curta');
    const root = rootOf(map)!;
    map = addNode(map, 'Ideias', { x: 200, y: 0 }, root.id, { note: 'anotar tudo', ref: { type: 'project', id: 'p1', label: 'ORBE' } });
    const child = map.nodes[1]!;
    map = addNode(map, 'Entrevistas', { x: 400, y: 0 }, child.id);
    map = labelEdge(map, map.edges[1]!.id, 'etapa');
    map = linkNodes(map, map.nodes[2]!.id, root.id, 'volta');
    const outline = outlineMindMap(map);
    expect(outline).toContain('# Plano');
    expect(outline).toContain('Descrição curta');
    expect(outline).toContain('- App ORBE');
    expect(outline).toContain('  - Ideias — Projeto: ORBE: anotar tudo');
    expect(outline).toContain('    - Entrevistas (etapa)');
    expect(outline.match(/App ORBE/g)).toHaveLength(1);
    expect(outline.match(/Entrevistas/g)).toHaveLength(1);
    expect(summaryOfMindMap(map)).toEqual({ nodes: 3, edges: 3, linked: 1 });
  });

  it('mede limites, busca sem acento e sugere nome de arquivo', () => {
    const map = addNode(newMindMap('Revisão de Cálculo', 'Raiz'), 'Integrais', { x: 300, y: -100 }, rootOf(newMindMap('x', 'y'))!.id, { note: 'capítulo 4' });
    const limits = mapLimits(map);
    expect(limits.maxX).toBe(300 + 92);
    expect(limits.minY).toBe(-100 - 30);
    expect(mapLimits({ ...map, nodes: [] })).toEqual({ minX: 0, minY: 0, maxX: 1, maxY: 1 });
    expect(searchMindMaps([map], 'calculo')).toHaveLength(1);
    expect(searchMindMaps([map], 'integrais')).toHaveLength(1);
    expect(searchMindMaps([map], 'capitulo')).toHaveLength(1);
    expect(searchMindMaps([map], 'nada a ver')).toHaveLength(0);
    expect(mindMapFileName(map, 'png')).toBe('orbe-mapa-revisao-de-calculo.png');
    expect(mindMapFileName({ ...map, name: '???' }, 'md')).toBe('orbe-mapa-sem-nome.md');
  });

  it('normaliza mapas vindos do banco ou de backup antigo sem confiar no formato', () => {
    expect(normalizeMindMap(null)).toBeNull();
    expect(normalizeMindMap({ name: 'sem id' })).toBeNull();
    const map = normalizeMindMap({
      id: 'm1', name: '  Mapa  ', nodes: [
        { id: 'a', text: 'Raiz', x: '10', y: '20', color: 'inválida' },
        { id: 'b', text: 'Filho', x: 5, y: 6, ref: { type: 'task', id: 't1', label: 'Fazer' } },
        { id: 'c', text: 'Ref ruim', ref: { type: 'alien', id: 'x', label: 'x' } },
      ], edges: [
        { id: 'e1', from: 'a', to: 'b', label: 'passo' },
        { id: 'e2', from: 'a', to: 'sumiu' },
        { id: 'e3', from: 'a', to: 'a' },
      ],
    })!;
    expect(map.name).toBe('Mapa');
    expect(map.nodes[0]!).toMatchObject({ x: 10, y: 20, color: MIND_MAP_COLORS[0] });
    expect(map.nodes[1]!.ref).toEqual({ type: 'task', id: 't1', label: 'Fazer' });
    expect(map.nodes[2]!.ref).toBeUndefined();
    expect(map.edges).toHaveLength(1);
    expect(createEdge('a', 'b', '  x  ').label).toBe('x');
  });

  it('aponta cada tipo de vínculo para a rota certa do ORBE', () => {
    expect(routeForRef({ type: 'note', id: 'n 1', label: 'N' })).toBe('/anotacoes?note=n%201');
    expect(routeForRef({ type: 'task', id: 't', label: 'T' })).toBe('/tarefas');
    expect(routeForRef({ type: 'project', id: 'p', label: 'P' })).toBe('/projetos');
    expect(routeForRef({ type: 'subject', id: 's', label: 'S' })).toBe('/estudos');
    expect(routeForRef({ type: 'assignment', id: 'a', label: 'A' })).toBe('/trabalhos');
    expect(routeForRef({ type: 'event', id: 'e', label: 'E' })).toBe('/agenda');
    expect(routeForRef({ type: 'habit', id: 'h', label: 'H' })).toBe('/habitos');
    expect(routeForRef({ type: 'library', id: 'l 1', label: 'L' })).toBe('/biblioteca?item=l%201');
  });
});
