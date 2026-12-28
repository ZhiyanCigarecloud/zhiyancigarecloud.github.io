import {readFileSync} from 'node:fs';
import type {Root} from 'mdast';

type Photo = {width:number; height:number; variants:{width:number;url:string}[]};
type Node = {
  type:string; name?:string; url?:string; alt?:string|null; title?:string|null;
  attributes?:{type:string; name?:string; value?:unknown}[];
  children?:Node[];
};

function attributes(values:Record<string,string>) {
  return Object.entries(values).map(([name,value])=>({type:'mdxJsxAttribute',name,value}));
}

// Keep the original URL in Markdown and the editor. Only published HTML uses previews.
export default function readingPhotos() {
  const photos:Record<string,Photo> = JSON.parse(readFileSync('scripts/reading-images.json','utf8'));
  function visit(node:Node, linked=false):Node {
    const markdown = node.type==='image';
    const url = markdown ? node.url : node.name==='img'
      ? node.attributes?.find(a=>a.name==='src')?.value : null;
    if (typeof url==='string' && photos[url]) {
      const {width,height,variants} = photos[url];
      const grid = /^\/img\/(beijing|nanjing|suzhou)\//.test(url);
      const attrs = markdown ? attributes({alt:node.alt || '',width:String(width),height:String(height),
        ...(node.title ? {title:node.title} : {})}) : node.attributes || [];
      const image:Node = {
        ...node, type:markdown?'mdxJsxTextElement':node.type, name:'img', children:[],
        attributes:[
          ...attrs.filter(a=>!['src','srcSet','sizes','loading','decoding'].includes(a.name || '')),
          ...attributes({
            src:variants[0].url, srcSet:variants.map(v=>v.url+' '+v.width+'w').join(', '),
            sizes:grid?'(max-width: 600px) 100vw, 361px':'(max-width: 800px) 100vw, 744px',
            loading:'lazy', decoding:'async', 'data-original':url,
          }),
        ],
      };
      if (!markdown || linked) return image;
      return {type:'mdxJsxTextElement',name:'PhotoLink',attributes:attributes({href:url}),children:[image]};
    }
    if (node.children) node.children=node.children.map(child=>visit(child,linked||node.type==='link'||node.name==='a'));
    return node;
  }
  return (tree:Root)=>{visit(tree as Node);};
}
