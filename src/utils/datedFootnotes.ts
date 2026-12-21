import type {Root} from 'mdast';

type Node = {
  type: string;
  identifier?: string;
  value?: string;
  children?: Node[];
};

function visibleText(node: Node): string {
  return node.value ?? node.children?.map(visibleText).join('') ?? '';
}

function isCalendarDate(date: string) {
  const parsed = new Date(date + 'T00:00:00Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

export default function datedFootnotes() {
  return (tree: Root) => {
    const root = tree as unknown as Node;
    const notes = new Map<string, {date: string; text: string; number?: number}>();
    for (const node of root.children ?? []) {
      if (node.type !== 'footnoteDefinition' || !node.identifier ||
        !/^note-\d+$/.test(node.identifier) || node.children?.length !== 1) continue;
      const match = /^(\d{4}-\d{2}-\d{2})\s+(.+)$/s.exec(visibleText(node.children[0]));
      if (match && isCalendarDate(match[1])) notes.set(node.identifier, {date: match[1], text: match[2]});
    }
    if (!notes.size) return;

    let number = 0;
    const used = new Set<string>();
    const fallback = new Set<string>();
    function replaceReferences(node: Node, insideLink = false) {
      const nestedLink = insideLink || node.type === 'link' || node.type === 'linkReference';
      if (!node.children) return;
      node.children = node.children.map(child => {
        const id = child.identifier;
        const note = child.type === 'footnoteReference' && id ? notes.get(id) : undefined;
        if (!note || !id) {
          replaceReferences(child, nestedLink);
          return child;
        }
        if (nestedLink) {
          fallback.add(id);
          return child;
        }
        if (!note.number) note.number = ++number;
        used.add(id);
        return {
          type: 'mdxJsxTextElement',
          name: 'CuratorFootnote',
          attributes: Object.entries({date: note.date, text: note.text, number: String(note.number)})
            .map(([name, value]) => ({type: 'mdxJsxAttribute', name, value})),
          children: [],
        };
      });
    }
    replaceReferences(root);
    root.children = root.children?.filter(node => node.type !== 'footnoteDefinition' ||
      !node.identifier || !used.has(node.identifier) || fallback.has(node.identifier));
  };
}
