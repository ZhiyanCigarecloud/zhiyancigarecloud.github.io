import type {Root} from 'mdast';

type Node = {
  type: string;
  value?: string;
  depth?: number;
  name?: string;
  url?: string;
  attributes?: {name?: string; value?: unknown}[];
  children?: Node[];
};

/** Chinese characters count individually; other letters/numbers count by word. */
export function countWords(text: string): number {
  const chinese = text.match(/\p{Script=Han}/gu)?.length ?? 0;
  const rest = text.replace(/\p{Script=Han}/gu, ' ');
  const words = rest.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
  return chinese + words;
}

function hasClass(node: Node, className: string): boolean {
  return node.attributes?.some(attr =>
    (attr.name === 'className' || attr.name === 'class') &&
    typeof attr.value === 'string' && attr.value.split(/\s+/).includes(className)) ?? false;
}

function visibleText(node: Node): string {
  if (['code', 'inlineCode', 'yaml', 'toml', 'html', 'mdxjsEsm', 'mdxFlowExpression', 'mdxTextExpression', 'image', 'imageReference', 'definition', 'footnoteDefinition'].includes(node.type)) return '';
  if (node.type === 'heading' && node.depth === 1) return '';
  if (['writing-date', 'album-date', 'article-word-count'].some(name => hasClass(node, name))) return '';
  if (node.name === 'figcaption') return '';
  if (node.type === 'paragraph' && node.children?.length === 1) {
    const child = node.children[0];
    if (child.type === 'link' && /^\/(halls|strata|wild|amber|fragments)\/(?:\?|$)/.test(child.url ?? '') && /返回/.test(visibleText(child))) return '';
  }
  if (node.type === 'text') return node.value ?? '';
  // Inline formatting does not split a word; separate block elements do.
  const inline = ['paragraph', 'heading', 'strong', 'emphasis', 'delete', 'link', 'linkReference', 'mdxJsxTextElement'].includes(node.type);
  return node.children?.map(visibleText).join(inline ? '' : '\n') ?? '';
}

export function countArticleWords(tree: Node): number {
  return countWords(visibleText(tree));
}

/** Reserve h1 for the article title, even for headings inside a poem. */
export function articleHeadings(){
  return (tree:Root)=>{
    const nodes=tree.children as unknown as Node[];
    if(!nodes.some(node=>hasClass(node,'writing-date'))) return;
    const headings:Node[]=[];
    function collect(node:Node){
      if(node.type==='heading') headings.push(node);
      node.children?.forEach(collect);
    }
    nodes.forEach(collect);
    if(headings.some(node=>node.depth===1)){
      for(const node of headings) node.depth=Math.min(6,(node.depth||1)+1);
    }
  };
}

/** Insert the count into every article at build time, including its static HTML. */
export default function remarkWordCount({labels = {},ranks = {}}: {labels?:Record<string,string>;ranks?:Record<string,string>} = {}) {
  return (tree: Root,file?:{data?:{frontMatter?:{slug?:string}}}) => {
    const nodes = tree.children as unknown as Node[];
    // The archive query is a permanent category ID. Only change the two
    // generated captions, never a matching phrase in the author's text.
    const footer = [...nodes].reverse().find(node=>node.type==='paragraph')?.children?.[0];
    if (footer?.type === 'link' && footer.url?.startsWith('/') && visibleText(footer).startsWith('← 返回')) {
      const url = new URL(footer.url, 'https://museum.invalid');
      const id = url.searchParams.get('category');
      const name = id && labels[url.pathname.split('/')[1]+'/'+id];
      if (name) {
        footer.children = [{type:'text',value:'← 返回'+name+'目录'}];
        const caption = nodes.find(node=>hasClass(node,'writing-date'));
        const line = caption?.children?.find(child=>child.type==='text' && child.value?.includes(' · '+id+' · '));
        if (line?.value) line.value = line.value.replace(' · '+id+' · ',()=> ' · '+name+' · ');
      }
    }
    const slug=file?.data?.frontMatter?.slug || '';
    const caption=nodes.find(node=>hasClass(node,'writing-date'));
    const line=caption?.children?.find(child=>child.type==='text' && child.value?.includes(' · '));
    if(line?.value && ranks[slug]) line.value=line.value.replace(/ · \d+(?=\s|$)/u,()=> ' · '+ranks[slug]);
    const count = countArticleWords(tree as unknown as Node);
    const dateIndex = nodes.findIndex(node => hasClass(node, 'writing-date'));
    const titleIndex = nodes.findIndex(node => node.type === 'heading' && node.depth === 1);
    const index = dateIndex >= 0 ? dateIndex + 1 : titleIndex >= 0 ? titleIndex + 1 : 0;
    tree.children.splice(index, 0, {
      type: 'paragraph',
      data: {hProperties: {className: ['article-word-count']}},
      children: [{type: 'text', value: `正文 ${count.toLocaleString('zh-CN')} 字`}],
    });
  };
}
