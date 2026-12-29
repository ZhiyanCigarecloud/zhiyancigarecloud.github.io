import useReadingPosition from './useReadingPosition';
import React, {useEffect, useRef, useState} from 'react';
import styles from './ReadingImages.module.css';

const selector = '.paper-sheets button, .travel-photo-grid a, .theme-doc-markdown a[href^="/img/"]';

export default function ReadingImages({children}: {children: React.ReactNode}) {
  useReadingPosition();
  const dialog = useRef<HTMLDialogElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const origin = useRef<HTMLElement | null>(null);
  const [photo, setPhoto] = useState({src:'', alt:'', number:0, total:0});
  const [large,setLarge] = useState(false);

  useEffect(() => {
    const viewer = dialog.current!;
    function back() {
      if (viewer.open) viewer.close();
    }
    window.addEventListener('popstate',back);
    return () => window.removeEventListener('popstate',back);
  },[]);

  function open(event: React.MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const trigger = event.target instanceof Element ? event.target.closest<HTMLElement>(selector) : null;
    const image = trigger?.querySelector('img');
    const viewer = dialog.current!;
    if (!trigger || !image || viewer.open || !viewer.showModal) return;
    event.preventDefault();
    event.stopPropagation();
    const images = Array.from(event.currentTarget.querySelectorAll(selector)).filter(el=>el.querySelector('img'));
    origin.current = trigger;
    setPhoto({src:trigger instanceof HTMLAnchorElement ? trigger.href : (image.dataset.original || image.src), alt:image.alt, number:images.indexOf(trigger)+1, total:images.length});
    setLarge(false);
    viewer.showModal();
    holder.current!.scrollTo(0,0);
    try { window.history.pushState({...window.history.state, museumPhoto:true}, '', window.location.href); }
    catch { /* Embedded browsers may only support the explicit close control. */ }
  }

  function closed() {
    origin.current?.focus({preventScroll:true});
    origin.current = null;
    if (window.history.state?.museumPhoto) window.history.back();
  }

  return <div className="museum-reader" onClickCapture={open}>
    {children}
    <dialog className={styles.viewer} ref={dialog} aria-label="图片预览" onClose={closed}>
      <div className={styles.bar}>
        <span>{photo.number} / {photo.total}</span>
        <button type="button" onClick={()=>setLarge(!large)}>{large ? '适应屏幕' : '放大'}</button>
        <button type="button" autoFocus onClick={()=>dialog.current?.close()}>关闭 ×</button>
      </div>
      <div ref={holder} className={styles.canvas} onClick={e=>{if(e.target===e.currentTarget) dialog.current?.close();}}>
        {photo.src && <img className={large ? styles.large : ''} alt={photo.alt} src={photo.src} onClick={()=>setLarge(!large)} />}
      </div>
    </dialog>
  </div>;
}
