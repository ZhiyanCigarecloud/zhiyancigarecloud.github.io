import React,{useEffect,useRef,useState} from 'react';
import styles from './ReadingTools.module.css';

export default function ReadingTools({archive}:{archive:string}){
  const bar=useRef<HTMLDivElement>(null);
  const [sections,setSections]=useState<{id:string;text:string;level:number}[]>([]);
  const [size,setSize]=useState(0);
  const [spacing,setSpacing]=useState(0);
  useEffect(()=>{
    const root=bar.current!.closest('.museum-reader')!;
    const article=root.querySelector<HTMLElement>('.theme-doc-markdown')!;
    const back=Array.from(article.querySelectorAll('a')).find(a=>a.textContent?.trim().startsWith('← 返回'));
    if(back && archive)back.href=archive;
    setSections(Array.from(article.querySelectorAll('h2[id],h3[id],h4[id]'),h=>({
      id:h.id,text:h.textContent?.replace(/[\u200b#]+$/,'').trim()||h.id,level:Number(h.tagName[1])
    })));
    try{
      const [a,b]=JSON.parse(localStorage.getItem('museum:reading-style')||'[0,0]');
      if([-1,0,1,2].includes(a))setSize(a);
      if([-1,0,1].includes(b))setSpacing(b);
    }catch{}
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
  useEffect(()=>{
    const article=bar.current!.closest('.museum-reader')!.querySelector<HTMLElement>('.theme-doc-markdown')!;
    article.classList.toggle(styles.sized,!!size);
    article.classList.toggle(styles.spaced,!!spacing);
    article.style.setProperty('--reader-font',18+size*2+'px');
    article.style.setProperty('--reader-leading',String(2+spacing*.4));
  },[size,spacing]);
  function adjust(a:number,b:number){
    setSize(a);setSpacing(b);
    try{localStorage.setItem('museum:reading-style',JSON.stringify([a,b]));}catch{}
  }
  return <>
    <div ref={bar} className={styles.progress} aria-hidden="true"/>
    <div className={styles.tools}>
      {sections.length>1&&<details><summary>目录</summary><nav aria-label="文章目录">
        {sections.map(h=><a key={h.id} href={'#'+encodeURIComponent(h.id)} style={{paddingLeft:(h.level-2)*14}}>{h.text}</a>)}
      </nav></details>}
      <details><summary>排版</summary>
        <div className={styles.options}>
          字号<button disabled={size<=-1} onClick={()=>adjust(size-1,spacing)} aria-label="减小字号">−</button>
          <button disabled={size>=2} onClick={()=>adjust(size+1,spacing)} aria-label="增大字号">＋</button>
          行距<button disabled={spacing<=-1} onClick={()=>adjust(size,spacing-1)} aria-label="缩小行距">−</button>
          <button disabled={spacing>=1} onClick={()=>adjust(size,spacing+1)} aria-label="增大行距">＋</button>
          <button onClick={()=>adjust(0,0)}>默认</button>
        </div>
      </details>
    </div>
  </>;
}
