/**
 * Helpers that look inside *open* shadow roots. Closed shadow roots are, by
 * design, inaccessible and are not supported.
 */

type Root = Document | ShadowRoot | Element;

/** Every open shadow root under `root` (one-off traversal; used on demand only). */
export function collectOpenShadowRoots(root: Root, limit = 500): ShadowRoot[] {
  const found: ShadowRoot[] = [];
  const stack: Root[] = [root];
  while (stack.length > 0 && found.length < limit) {
    const current = stack.pop()!;
    const doc = current.ownerDocument ?? (current as Document);
    const ownShadow = current.nodeType === 1 ? (current as Element).shadowRoot : null;
    if (ownShadow && !found.includes(ownShadow)) {
      found.push(ownShadow);
      stack.push(ownShadow);
    }
    const walker = doc.createTreeWalker(current, 1 /* NodeFilter.SHOW_ELEMENT */);
    let node = walker.nextNode() as Element | null;
    while (node) {
      if (node.shadowRoot) {
        found.push(node.shadowRoot);
        stack.push(node.shadowRoot);
      }
      node = walker.nextNode() as Element | null;
    }
  }
  return found;
}

export function isVideoElement(node: unknown): node is HTMLVideoElement {
  return (
    typeof node === 'object' &&
    node !== null &&
    (node as Element).nodeType === 1 &&
    (node as Element).localName === 'video'
  );
}

/** All videos in `root`, including inside open shadow roots. */
export function deepQueryVideos(root: Document | ShadowRoot | Element): HTMLVideoElement[] {
  const result = new Set<HTMLVideoElement>();
  if (isVideoElement(root)) result.add(root);
  root.querySelectorAll('video').forEach((v) => result.add(v));
  for (const shadow of collectOpenShadowRoots(root)) {
    shadow.querySelectorAll('video').forEach((v) => result.add(v));
  }
  return Array.from(result);
}

/**
 * Videos under a viewport point, piercing open shadow roots. Used to discover
 * shadow-DOM videos lazily when the pointer moves over them, instead of
 * scanning the whole document.
 */
export function deepVideosFromPoint(
  doc: Document,
  x: number,
  y: number,
  onShadowRoot?: (root: ShadowRoot) => void,
): HTMLVideoElement[] {
  const videos: HTMLVideoElement[] = [];
  const visited = new Set<ShadowRoot>();
  const visit = (root: Document | ShadowRoot, depth: number) => {
    if (depth > 8 || typeof root.elementsFromPoint !== 'function') return;
    for (const el of root.elementsFromPoint(x, y)) {
      if (isVideoElement(el)) videos.push(el);
      const shadow = el.shadowRoot;
      if (shadow && !visited.has(shadow)) {
        visited.add(shadow);
        onShadowRoot?.(shadow);
        visit(shadow, depth + 1);
      }
    }
  };
  visit(doc, 0);
  return Array.from(new Set(videos));
}
