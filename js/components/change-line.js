/** A proposed change of a graph or of a document-level relation (bridge/changes.py), as one short line. */

export function changeLine(c) {
  const span = Array.isArray(c.span) ? ` [${c.span.join('-')}]` : '';
  switch (c.op) {
    case 'add_node': return `+ (${c.var} / ${c.concept}${span})  ← ${c.parent} :${String(c.role || '').replace(/^:/, '')}`;
    case 'delete_node': return `− ${c.var}`;
    case 'rename_node': return `${c.var} / → ${c.concept}`;
    case 'add_relation': return `+ ${c.source} :${String(c.role || '').replace(/^:/, '')} ${c.target}`;
    case 'delete_relation': return `− ${c.source} :${String(c.role || '').replace(/^:/, '')} ${c.target}`;
    case 'set_attribute': return c.value == null || c.value === '' ? `− ${c.var} :${c.attribute}` : `${c.var} :${c.attribute} ${c.value}`;
    case 'set_span': return `${c.var} ↦ ${Array.isArray(c.span) ? `[${c.span.join('-')}]` : '∅'}`;
    case 'add_doc_relation': return `+ ${c.group || ''}: (${c.source} :${String(c.relation || '').replace(/^:/, '')} ${c.target})`;
    case 'delete_doc_relation': return `− ${c.group || ''}: (${c.source} ${c.relation ? `:${String(c.relation).replace(/^:/, '')} ` : '… '}${c.target})`;
    case 'set_doc_relation': return `${c.group || ''}: (${c.source} → :${String(c.relation || '').replace(/^:/, '')} ${c.target})`;
    default: return JSON.stringify(c);
  }
}
