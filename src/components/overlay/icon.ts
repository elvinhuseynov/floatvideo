const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(doc: Document, name: string, attrs: Record<string, string>): SVGElement {
  const el = doc.createElementNS(SVG_NS, name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

/** Minimal Picture-in-Picture glyph, built with DOM APIs (no innerHTML). */
export function createPipIcon(doc: Document): SVGElement {
  const svg = svgEl(doc, 'svg', {
    viewBox: '0 0 24 24',
    'aria-hidden': 'true',
    focusable: 'false',
  });
  svg.append(
    svgEl(doc, 'rect', {
      x: '2.6',
      y: '4.6',
      width: '18.8',
      height: '14.8',
      rx: '2.6',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.8',
    }),
    svgEl(doc, 'rect', {
      x: '11.6',
      y: '11.4',
      width: '7.6',
      height: '5.8',
      rx: '1.3',
      fill: 'currentColor',
    }),
  );
  return svg;
}
