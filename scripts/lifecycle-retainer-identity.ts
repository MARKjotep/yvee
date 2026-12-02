// Heap snapshot IDs are compared only with IDs returned by CDP, never by node name.
// A non-weak graph path is diagnostic evidence, not proof of source ownership.
type Snapshot = {
  snapshot: { meta: { node_fields: string[]; node_types: unknown[]; edge_fields: string[]; edge_types: unknown[] } };
  nodes: number[]; edges: number[]; strings: string[];
};

export function inspectSnapshot(json: string, ids: Record<string, string | null>) {
  const s = JSON.parse(json) as Snapshot;
  const nf = s.snapshot.meta.node_fields, ef = s.snapshot.meta.edge_fields;
  const ni = (name: string) => { const i = nf.indexOf(name); if (i < 0) throw new Error(`Missing node field ${name}`); return i; };
  const ei = (name: string) => { const i = ef.indexOf(name); if (i < 0) throw new Error(`Missing edge field ${name}`); return i; };
  const nt = ni('type'), nn = ni('name'), nid = ni('id'), nc = ni('edge_count');
  const et = ei('type'), en = ei('name_or_index'), to = ei('to_node');
  const nodeTypes = s.snapshot.meta.node_types[nt] as string[], edgeTypes = s.snapshot.meta.edge_types[et] as string[];
  const n = s.nodes.length / nf.length;
  const targets = new Map<number, string[]>();
  for (const [label, id] of Object.entries(ids)) {
    if (id && id !== '0') { const key = Number(id); targets.set(key, [...(targets.get(key) ?? []), label]); }
  }
  const matches: Record<string, { index: number; id: string; type: string; name: string }> = {};
  const offsets = new Uint32Array(n + 1);
  let edgeOffset = 0;
  for (let i = 0; i < n; i++) {
    const base = i * nf.length;
    offsets[i] = edgeOffset;
    edgeOffset += s.nodes[base + nc]! * ef.length;
    for (const label of targets.get(s.nodes[base + nid]!) ?? []) {
      matches[label] = { index: i, id: String(s.nodes[base + nid]), type: nodeTypes[s.nodes[base + nt]!] ?? '?', name: s.strings[s.nodes[base + nn]!] ?? '?' };
    }
  }
  offsets[n] = edgeOffset;
  if (edgeOffset !== s.edges.length) throw new Error('Snapshot edge count mismatch');
  // Root-to-target BFS, excluding explicitly weak edges. Internal and hidden
  // edges remain visible in the result and must not be treated as ownership proof.
  const parent = new Int32Array(n).fill(-1), via = new Int32Array(n).fill(-1), queue = new Int32Array(n);
  let head = 0, tail = 1; queue[0] = 0; parent[0] = 0;
  while (head < tail) {
    const from = queue[head++]!;
    for (let p = offsets[from]!; p < offsets[from + 1]!; p += ef.length) {
      if (edgeTypes[s.edges[p + et]!] === 'weak') continue;
      const dest = s.edges[p + to]! / nf.length;
      if (!Number.isInteger(dest) || dest < 0 || dest >= n) throw new Error('Invalid snapshot edge');
      if (parent[dest] !== -1) continue;
      parent[dest] = from; via[dest] = p; queue[tail++] = dest;
    }
  }
  const describe = (index: number) => { const b = index * nf.length; return { id: String(s.nodes[b + nid]), type: nodeTypes[s.nodes[b + nt]!] ?? '?', name: s.strings[s.nodes[b + nn]!] ?? '?' }; };
  return Object.fromEntries(Object.entries(ids).map(([label, id]) => {
    const match = matches[label];
    if (!id || id === '0') return [label, { heapObjectId: id, status: 'no usable CDP heap ID' }];
    if (!match) return [label, { heapObjectId: id, status: 'ID absent in snapshot; collection or protocol identity limitation' }];
    if (parent[match.index] === -1) return [label, { heapObjectId: id, status: 'matched; no path excluding weak edges', node: describe(match.index) }];
    const path: Array<{ node: ReturnType<typeof describe>; edge?: { kind: string; name: string | number } }> = [];
    for (let cursor = match.index; cursor !== 0; cursor = parent[cursor]!) {
      const p = via[cursor]!, kind = edgeTypes[s.edges[p + et]!] ?? '?', raw = s.edges[p + en]!;
      path.push({ node: describe(cursor), edge: { kind, name: kind === 'element' || kind === 'hidden' ? raw : (s.strings[raw] ?? String(raw)) } });
    }
    path.push({ node: describe(0) }); path.reverse();
    const artifact = path.some(part => /console|inspector|devtools|__identityProbe|object group/i.test(`${part.node.name} ${part.edge?.name ?? ''}`));
    return [label, { heapObjectId: id, status: 'matched', node: describe(match.index), path: path.slice(0, 80), pathTruncated: path.length > 80, possibleInstrumentationArtifact: artifact, ambiguousInternalEdges: path.some(part => part.edge && ['internal', 'hidden'].includes(part.edge.kind)) }];
  }));
}
