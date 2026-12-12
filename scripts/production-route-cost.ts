/** Static source-fixture model. A declared stylesheet is not evidence of an HTTP request. */
export type FileSize = { raw: number; gzip: number; brotli: number };
export type OutputNode = {
  size: FileSize;
  sources: readonly string[];
  imports: readonly { url: string; dynamic: boolean }[];
};
export type Destination = { route: string; selectedSources: readonly string[]; declaredCss: readonly string[] };

function total(urls: Iterable<string>, files: ReadonlyMap<string, { size: FileSize }>) {
  const size = { raw: 0, gzip: 0, brotli: 0 };
  const unique = [...new Set(urls)].sort();
  for (const url of unique) {
    const file = files.get(url);
    if (!file) throw new Error(`Unknown emitted or declared URL: ${url}`);
    size.raw += file.size.raw;
    size.gzip += file.size.gzip;
    size.brotli += file.size.brotli;
  }
  return { urls: unique, size };
}

export function accountNavigation(
  js: ReadonlyMap<string, OutputNode>,
  entry: string,
  styles: ReadonlyMap<string, { size: FileSize }>,
  sharedCss: readonly string[],
  destinations: readonly Destination[],
  sequence: readonly string[],
) {
  function addStaticClosure(loaded: Set<string>, start: string) {
    const pending = [start];
    while (pending.length) {
      const url = pending.pop()!;
      if (loaded.has(url)) continue;
      const node = js.get(url);
      if (!node) throw new Error(`Missing JS output: ${url}`);
      loaded.add(url);
      for (const edge of node.imports) if (!edge.dynamic) pending.push(edge.url);
    }
  }

  const entryFiles = new Set<string>();
  addStaticClosure(entryFiles, entry);
  const summarize = (scripts: Iterable<string>, css: Iterable<string>) => ({
    js: total(scripts, js), declaredCss: total(css, styles),
  });
  const bootstrap = summarize(entryFiles, sharedCss);

  // Follow only edges reachable from the active route. A previous visit affects
  // incremental cost, not which dynamic children are eligible for this route.
  function select(destination: Destination) {
    const loaded = new Set(entryFiles);
    const selectedEdges: { from: string; to: string }[] = [];
    for (const source of destination.selectedSources) {
      if ([...loaded].some(url => js.get(url)!.sources.includes(source))) continue;
      const matches = new Map<string, string>();
      for (const from of loaded) {
        for (const edge of js.get(from)!.imports) {
          if (edge.dynamic && js.get(edge.url)?.sources.includes(source)) matches.set(edge.url, from);
        }
      }
      if (matches.size !== 1) {
        throw new Error(`${destination.route}: expected one reachable dynamic target for ${source}, found ${matches.size}`);
      }
      const [to, from] = [...matches][0]!;
      selectedEdges.push({ from, to });
      addStaticClosure(loaded, to);
    }
    return { ...destination, selectedEdges, loaded };
  }

  const routes = new Map(destinations.map(destination => [destination.route, select(destination)]));
  function walk(paths: readonly string[]) {
    const seen = new Set(entryFiles);
    const css = new Set(sharedCss);
    return paths.map(route => {
      const destination = routes.get(route);
      if (!destination) throw new Error(`Unknown route: ${route}`);
      const { loaded, declaredCss, selectedEdges, selectedSources } = destination;
      const incremental = summarize([...loaded].filter(url => !seen.has(url)), declaredCss.filter(url => !css.has(url)));
      for (const url of loaded) seen.add(url);
      for (const url of declaredCss) css.add(url);
      return { route, selectedSources, selectedEdges, incremental, cumulative: summarize(seen, css) };
    });
  }
  const coldRoutes = destinations.map(({ route }) => walk([route])[0]!);
  return { bootstrap, coldRoutes, journey: walk(sequence) };
}

export type NavigationReport = ReturnType<typeof accountNavigation>;
