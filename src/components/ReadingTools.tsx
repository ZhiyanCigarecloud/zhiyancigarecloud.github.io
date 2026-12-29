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
  const panel=useRef<HTMLDivElement>(null);
  const toggle=useRef<HTMLButtonElement>(null);
  const list=useRef<HTMLElement>(null);
  const [active,setActive]=useState('');
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    if(!open)return;
    function outside(event:PointerEvent){
      if(!panel.current?.contains(event.target as Node))setOpen(false);
    }
    function escape(event:KeyboardEvent){
      if(event.key==='Escape'){setOpen(false);toggle.current?.focus();}
    }
    document.addEventListener('pointerdown',outside);
    document.addEventListener('keydown',escape);
    return ()=>{
      document.removeEventListener('pointerdown',outside);
      document.removeEventListener('keydown',escape);
    };
  },[open]);
  useEffect(()=>{
    const nav=list.current;
    const link=nav?.querySelector<HTMLElement>('[aria-current]');
    if(!nav||!link)return;
    const top=link.offsetTop-nav.scrollTop;
    if(top<0||top+link.offsetHeight>nav.clientHeight)
      nav.scrollTop=link.offsetTop-nav.clientHeight/2;
  },[active,open]);
  const bar=useRef<HTMLDivElement>(null);
  const [sections,setSections]=useState<{id:string;text:string;level:number}[]>([]);
  useEffect(()=>{
    const root=bar.current!.closest('.museum-reader')!;
    const article=root.querySelector<HTMLElement>('.theme-doc-markdown')!;
    const back=Array.from(article.querySelectorAll('a')).find(a=>a.textContent?.trim().startsWith('← 返回'));
    if(back && archive)back.href=archive;
    const headings=Array.from(article.querySelectorAll('h2[id],h3[id],h4[id]'));
    setSections(headings.map(h=>({
      id:h.id,text:h.textContent?.replace(/[\u200b#]+$/,'').trim()||h.id,level:Number(h.tagName[1])
    })));
    try{localStorage.removeItem('museum:reading-style');}catch{}
    function progress(){
      const rect=article.getBoundingClientRect();
      let current='';
      for(const heading of headings){
        if(heading.getBoundingClientRect().top>innerHeight*0.25)break;
        current=heading.id;
      }
      if(headings.length&&scrollY+innerHeight>=document.documentElement.scrollHeight-2)
        current=headings[headings.length-1].id;
      setActive(current);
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
    </div>
    {sections.length>1&&<div ref={panel} className={styles.toc}>
      <button type="button" ref={toggle} aria-expanded={open} aria-controls="article-toc"
        onClick={()=>setOpen(!open)}>{open?'收起':'目录'}</button>
      <div id="article-toc" className={styles.sheet} data-open={open}>
        <strong>目录</strong>
        <nav ref={list} aria-label="文章目录">
          {sections.map(h=><a key={h.id} href={'#'+encodeURIComponent(h.id)}
            aria-current={active===h.id?'location':undefined}
            onClick={()=>setOpen(false)}
            style={{paddingLeft:14+(h.level-2)*14}}>{h.text}</a>)}
        </nav>
      </div>
    </div>}
  </>;
}
