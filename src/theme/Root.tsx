import React, {useEffect} from 'react';

/** Keep click feedback across page changes without delaying navigation. */
export default function Root({children}: {children: React.ReactNode}) {
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const active = new Map<HTMLElement, Animation>();
    function ripple(event: PointerEvent) {
      if (motion.matches || !event.isPrimary || event.button !== 0) return;
      const target = event.target instanceof Element
        ? event.target.closest('a[href], button, [role="button"], summary') : null;
      if (!target || target.matches(':disabled, [aria-disabled="true"]')) return;
      const mark = document.createElement('span');
      mark.className = 'museum-click-ripple';
      mark.setAttribute('aria-hidden', 'true');
      mark.style.left = `${event.clientX}px`;
      mark.style.top = `${event.clientY}px`;
      document.body.append(mark);
      const animation = mark.animate([
        {transform: 'translate(-50%, -50%) scale(.25)', opacity: .55},
        {transform: 'translate(-50%, -50%) scale(1.45)', opacity: 0},
      ], {duration: 460, easing: 'cubic-bezier(.16,1,.3,1)'});
      active.set(mark, animation);
      animation.onfinish = () => {mark.remove(); active.delete(mark);};
    }
    document.addEventListener('pointerdown', ripple, {passive: true});
    return () => {
      document.removeEventListener('pointerdown', ripple);
      active.forEach((animation, mark) => {animation.cancel(); mark.remove();});
      active.clear();
    };
  }, []);
  return <>{children}<Pomodoro /></>;
}


function Pomodoro() {
  const [shown,setShown] = React.useState(false);
  const [loaded,setLoaded] = React.useState(false);
  const toggle = React.useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!shown) return;
    function close(e: KeyboardEvent) {
      if (e.key === 'Escape'){
        setShown(false);
        toggle.current?.focus();
      }
    }
    function message(e: MessageEvent) {
      if (e.origin === location.origin && e.data === 'museum-clock-hide') {
        setShown(false);
        toggle.current?.focus();
      }
    }
    window.addEventListener('keydown',close);
    window.addEventListener('message',message);
    return () => {
      window.removeEventListener('keydown',close);
      window.removeEventListener('message',message);
    };
  },[shown]);
  return <aside aria-label="小龙番茄钟" style={{position:'fixed',right:'max(14px, env(safe-area-inset-right))',bottom:'max(18px, env(safe-area-inset-bottom))',zIndex:1001}}>
    {loaded && <iframe id="museum-clock" title="小龙番茄钟" src="/museum-clock/index.html" allow="autoplay"
      style={{position:'absolute',display:shown?'block':'none',right:0,bottom:64,width:'min(440px, 100vw - 28px, 100dvh - 110px)',height:'min(440px, 100vw - 28px, 100dvh - 110px)',minWidth:'min(300px, 100vw - 28px)',maxWidth:'none',border:0,borderRadius:20,background:'#151b36',boxShadow:'0 12px 48px #12122a55'}}/>}
    <button ref={toggle} type="button" aria-label={shown?'收起番茄钟':'打开番茄钟'} aria-expanded={shown} aria-controls={loaded?'museum-clock':undefined}
      onClick={()=>{setLoaded(true);setShown(!shown);}}
      style={{display:'grid',placeItems:'center',width:54,height:54,padding:0,borderRadius:'50%',background:'#22274b',border:'2px solid #ada6e1',boxShadow:'0 5px 18px #17113240',cursor:'pointer'}}>
      <svg width="32" height="32" viewBox="0 0 16 16" aria-hidden="true">
       {shown?<path d="M4 4L12 12M12 4L4 12" stroke="#fff1cc" strokeWidth="1.3"/>:<g shapeRendering="crispEdges">
        <path fill="#f58797" d="M4 5h8v1h2v2h1v4h-2v2H3v-2H1V8h1V6h2z"/>
        <path fill="#ca5775" d="M3 12h9v-2h2V8h1v4h-2v2H3z"/>
        <path fill="#a4dc96" d="M7 1h2v3h4v1h-3v2H6V5H3V4h4z"/>
        <path fill="#ffe9bd" d="M3 8h2v2H3zM13 1h1v1h1v1h-1v1h-1V3h-1V2h1z"/>
       </g>}
      </svg>
    </button>
  </aside>;
}
