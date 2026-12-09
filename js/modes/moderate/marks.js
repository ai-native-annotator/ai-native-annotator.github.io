/**
 * Adjudicate mode: the points of a sentence coloured in the texts that show it. Every piece of a
 * text (components/umr-edit.js hands them over as it makes them) that a point is about gets the
 * colour of how the point was settled, and the point's number, so that pointing at it anywhere
 * shows it everywhere: in each annotator's column, in the draft, and in its explanation.
 */

const keyOf = (m) => (m.t === 'node' ? `n|${m.var}` : m.t === 'attr' ? `a|${m.var}|${m.attr}` : m.t === 'edge' ? `e|${m.a}|${m.b}` : `d|${m.group}|${m.a}|${m.b}`);

/**
 * For one text: `decorate` to give to whoever writes it, and `paint()` once it is written.
 * points, modes: the sentence's points and each one's mode; name: the annotator whose text it is
 * ('' for the draft). A piece of an annotator's text also says whether that reading is the one the
 * draft has (won) or not (lost).
 */
export function marker(points, modes, name = '') {
  const pieces = new Map();
  const decorate = (span, a) => {
    if (a.t === 'node' && a.part !== 'concept') return;        // a node is marked where its concept is written
    const k = keyOf(a);
    if (!pieces.has(k)) pieces.set(k, []);
    pieces.get(k).push(span);
  };
  const paint = () => points.forEach((p, k) => {
    const won = !name || p.readings[name]?.key === p.current.key;
    for (const m of p.marks[name] || []) {
      // a relation is written from either end; an attribute that is not there is marked at its node
      const spans = pieces.get(keyOf(m)) || (m.t === 'edge' ? pieces.get(`e|${m.b}|${m.a}`) : m.t === 'attr' ? pieces.get(`n|${m.var}`) : null) || [];
      for (const span of spans) {
        span.classList.add('pt', `pt-${modes[k]}`);
        if (name) span.classList.add(won ? 'won' : 'lost');
        span.dataset.pts = span.dataset.pts ? `${span.dataset.pts} ${k}` : String(k);
      }
    }
  });
  return { decorate, paint };
}

/** Point k shown everywhere it is (its pieces of every text, its explanation), and nothing else. */
export function lightPoint(root, k) {
  root.querySelectorAll('.pt-on').forEach((x) => x.classList.remove('pt-on'));
  if (k === null || k === undefined) return;
  root.querySelectorAll(`[data-pts~="${k}"], .md-point[data-k="${k}"]`).forEach((x) => x.classList.add('pt-on'));
}

/**
 * Pointing at a point in any of `parts` (elements under `root`: the columns, the explanations)
 * shows it everywhere under `root`; a click on a piece of text brings its explanation into view.
 */
export function linkPoints(root, parts) {
  const at = (e) => {
    const el = e.target.closest?.('[data-pts], .md-point');
    return el ? el.dataset.k ?? el.dataset.pts.split(' ')[0] : null;
  };
  let on = null;
  const show = (k) => { if (k !== on) { on = k; lightPoint(root, k); } };
  for (const part of parts) {
    part.addEventListener('mouseover', (e) => show(at(e)));
    part.addEventListener('mouseleave', () => show(null));
    part.addEventListener('click', (e) => {
      const el = e.target.closest?.('[data-pts]');
      if (el) root.querySelector(`.md-point[data-k="${el.dataset.pts.split(' ')[0]}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }
}
