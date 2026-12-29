import React,{useEffect,useRef,useState} from 'react';
import styles from './ReadingTools.module.css';

export default function ReadingTools({archive,sharePath}:{archive:string;sharePath?:string}){
  const [copied,setCopied]=useState(false);
  useEffect(()=>{
    if(!copied)return;
    const timer=setTimeout(()=>setCopied(false),2000);
    return ()=>clearTimeout(timer);
  },[copied]);
  async function copyLink(){
    const url=new URL(sharePath!,location.origin).href;
    try{await navigator.clipboard.writeText(url);setCopied(true);}
    catch{window.prompt('复制永久链接',url);}
  }
  const bar=useRef<HTMLDivElement>(null);
  const [sections,setSections]=useState<{id:string;text:string;level:number}[]>([]);
  useEffect(()=>{
    const root=bar.current!.closest('.museum-reader')!;
    const article=root.querySelector<HTMLElement>('.theme-doc-markdown')!;
    const back=Array.from(article.querySelectorAll('a')).find(a=>a.textContent?.trim().startsWith('← 返回'));
    if(back && archive)back.href=archive;
    setSections(Array.from(article.querySelectorAll('h2[id],h3[id],h4[id]'),h=>({
      id:h.id,text:h.textContent?.replace(/[\u200b#]+$/,'').trim()||h.id,level:Number(h.tagName[1])
    })));
    try{localStorage.removeItem('museum:reading-style');}catch{}
    function progress(){
      const rect=article.getBoundingClientRect();
      const fraction=(innerHeight-rect.top)/Math.max(rect.height,1);
      if(bar.current)bar.current.style.transform='scaleX('+Math.min(1,Math.max(0,fraction))+')';
    }
    const observer=new ResizeObserver(progress);
    observer.observe(article);
    window.addEventListener('scroll',progress,{passive:true});
    window.addEventListener('resize',progress);
    progress();
    return ()=>{observer.disconnect();window.removeEventListener('scroll',progress);window.removeEventListener('resize',progress);};
  },[archive]);
  return <>
    <div ref={bar} className={styles.progress} aria-hidden="true"/>
    <div className={styles.tools}>
      {sharePath&&<button type="button" onClick={copyLink} aria-live="polite">{copied?'已复制':'复制永久链接'}</button>}
      {sections.length>1&&
      <details><summary>目录</summary><nav aria-label="文章目录">
        {sections.map(h=><a key={h.id} href={'#'+encodeURIComponent(h.id)} style={{paddingLeft:(h.level-2)*14}}>{h.text}</a>)}
      </nav></details>}
    </div>
  </>;
}
