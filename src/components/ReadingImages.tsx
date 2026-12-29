import useReadingPosition from './useReadingPosition';
import React, {useEffect, useRef, useState} from 'react';
import styles from './ReadingImages.module.css';

const selector = '.paper-sheets button, .travel-photo-grid a, .theme-doc-markdown a[href^="/img/"]';
const distance = (touches:React.TouchList) =>
  Math.hypot(touches[0].clientX-touches[1].clientX,touches[0].clientY-touches[1].clientY);

export default function ReadingImages({children,readingKey}: {readingKey?:string;children: React.ReactNode}) {
  useReadingPosition(readingKey);
  const dialog = useRef<HTMLDialogElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const origin = useRef<HTMLElement | null>(null);
  const images = useRef<HTMLElement[]>([]);
  const [index,setIndex] = useState(-1);
  const [zoom,setZoom] = useState(1);
  const [ratio,setRatio] = useState(1);
  const gesture = useRef({x:0,y:0,span:0,scale:1,ignoreUntil:0});
  const trigger = images.current[index];
  const photo = trigger?.querySelector('img');
  const total = images.current.length;
  const src = trigger?.tagName==='A'
    ? (trigger as HTMLAnchorElement).href : photo?.dataset.original || photo?.src;

  useEffect(() => {
    const back = () => dialog.current?.close();
    window.addEventListener('popstate',back);
    return () => window.removeEventListener('popstate',back);
  },[]);

  function show(next:number) {
    if(next < 0 || next >= images.current.length) return;
    setZoom(1);
    setIndex(next);
    holder.current?.scrollTo(0,0);
  }

  function open(event: React.MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>(selector) : null;
    const viewer = dialog.current!;
    if (!target?.querySelector('img') || viewer.open || !viewer.showModal) return;
    event.preventDefault();
    event.stopPropagation();
    images.current = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(selector)).filter(el=>el.querySelector('img'));
    origin.current = target;
    viewer.showModal();
    show(images.current.indexOf(target));
    try { window.history.pushState({...window.history.state, museumPhoto:true}, '', window.location.href); }
    catch { /* Embedded browsers may only support the explicit close control. */ }
  }

  function closed() {
    origin.current?.focus({preventScroll:true});
    origin.current = null;
    setIndex(-1);
    if (window.history.state?.museumPhoto) window.history.back();
  }

  function resize(scale:number) {
    const area=holder.current!;
    const next=Math.max(1,Math.min(5,scale));
    const x=(area.scrollLeft+area.clientWidth/2)/area.scrollWidth;
    const y=(area.scrollTop+area.clientHeight/2)/area.scrollHeight;
    setZoom(next);
    requestAnimationFrame(()=>area.scrollTo(x*area.scrollWidth-area.clientWidth/2,y*area.scrollHeight-area.clientHeight/2));
  }

  function start(e:React.TouchEvent) {
    const t=e.touches;
    gesture.current={x:t[0].clientX,y:t[0].clientY,span:t.length===2?distance(t):0,scale:zoom,ignoreUntil:0};
  }
  function end(e:React.TouchEvent) {
    const g=gesture.current;
    const dx=e.changedTouches[0].clientX-g.x, dy=e.changedTouches[0].clientY-g.y;
    if(g.span || Math.abs(dx)+Math.abs(dy)>12)g.ignoreUntil=Date.now()+400;
    if(!g.span && !e.touches.length && zoom===1 && Math.abs(dx)>Math.max(48,Math.abs(dy)*1.4))show(index+(dx<0?1:-1));
  }
  return <div className="museum-reader" onClickCapture={open}>
    {children}
    <dialog className={styles.viewer} ref={dialog} aria-label="图片预览" onClose={closed}
      onKeyDown={e=>{if(e.key==='ArrowLeft')show(index-1);if(e.key==='ArrowRight')show(index+1);}}>
      <div className={styles.bar}>
        {total>1&&<button aria-label="上一张" disabled={index===0} onClick={()=>show(index-1)}>‹</button>}
        <span aria-live="polite">{index+1} / {total}</span>
        {total>1&&<button aria-label="下一张" disabled={index===total-1} onClick={()=>show(index+1)}>›</button>}
        <button type="button" onClick={()=>resize(zoom>1?1:2.5)}>{zoom>1?'还原':'放大'}</button>
        <button type="button" autoFocus onClick={()=>dialog.current?.close()}>关闭 ×</button>
      </div>
      <div ref={holder} className={styles.canvas} onTouchStart={start} onTouchEnd={end}
        onTouchMove={e=>{const g=gesture.current;if(g.span && e.touches.length===2)resize(g.scale*distance(e.touches)/g.span);}}
        onClick={e=>{if(Date.now()<gesture.current.ignoreUntil)return;
          if(e.target===e.currentTarget)dialog.current?.close();else resize(zoom>1?1:2.5);}}>
        {photo && <img key={src} alt={photo.alt} src={src}
          onLoad={e=>setRatio(e.currentTarget.naturalWidth/e.currentTarget.naturalHeight)}
          style={zoom===1?undefined:{maxWidth:'none',maxHeight:'none',cursor:'zoom-out',width:`min(${100*zoom}%, ${(holder.current?.clientHeight||0)*ratio*zoom}px)`,height:'auto'}} />}
      </div>
    </dialog>
  </div>;
}
