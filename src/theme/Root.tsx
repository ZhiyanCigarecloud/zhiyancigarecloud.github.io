import React, {useEffect} from 'react';
import {clockPanelPlacement} from '../utils/clockPanel';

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


function useClockDock(toggle: {current: HTMLButtonElement | null}, shown: boolean) {
  const wakeRef = React.useRef<(() => void) | null>(null);
  useEffect(() => {
    const target = toggle.current;
    const parent = target?.parentElement;
    const bounds = parent?.parentElement;
    if (!target || !parent || !bounds) return;
    const button = target, dock = parent, board = bounds;

    const key = 'museum-clock-dock-v1';
    let left = false;
    let heightRatio = 1;
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      if (typeof saved?.left === 'boolean' && Number.isFinite(saved.y)) {
        left = saved.left;
        heightRatio = Math.max(0, Math.min(1, saved.y));
      }
    } catch { /* Storage can be disabled. */ }

    const rangeX = () => Math.max(0, bounds.clientWidth - button.offsetWidth);
    const rangeY = () => Math.max(0, bounds.clientHeight - button.offsetHeight);
    function place(x: number, y: number) {
      const ballX = rangeX() + x;
      const ballY = rangeY() + y;
      const panel = clockPanelPlacement(board.clientWidth, board.clientHeight,
        ballX, ballY, button.offsetWidth, button.offsetHeight);
      // Position the iframe relative to this same draggable dock. Recompute
      // while moving, not just after release; it also works before first open.
      dock.style.setProperty('--clock-panel-left', (panel.x - ballX) + 'px');
      dock.style.setProperty('--clock-panel-top', (panel.y - ballY) + 'px');
      dock.style.setProperty('--clock-panel-width', panel.width + 'px');
      dock.style.setProperty('--clock-panel-height', panel.height + 'px');
      dock.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    }
    function snap() {
      place(left ? -rangeX() : 0, (heightRatio - 1) * rangeY());
    }

    let pointer: number | null = null;
    let startX = 0, startY = 0, originX = 0, originY = 0;
    let dragging = false, suppressClick = false, hovering = false;
    let hold = 0, idle = 0;
    function fade() {
      if (button.getAttribute('aria-expanded') !== 'true' && pointer === null && !hovering && !button.matches(':focus-visible')) {
        button.style.opacity = '0.38';
      }
    }
    function wake() {
      button.style.opacity = '1';
      window.clearTimeout(idle);
      idle = window.setTimeout(fade, 2500);
    }
    function enter(e: PointerEvent) {
      hovering = e.pointerType === 'mouse';
      wake();
    }
    function leave() {
      hovering = false;
      wake();
    }
    function down(e: PointerEvent) {
      if (!e.isPrimary || e.button !== 0 || pointer !== null) return;
      pointer = e.pointerId;
      suppressClick = false;
      startX = e.clientX;
      startY = e.clientY;
      button.setPointerCapture(pointer);
      wake();
      hold = window.setTimeout(() => {
        dragging = suppressClick = true;
        originX = left ? -rangeX() : 0;
        originY = (heightRatio - 1) * rangeY();
        button.style.cursor = 'grabbing';
        button.style.scale = '1.08';
      }, 350);
    }
    function move(e: PointerEvent) {
      if (pointer !== e.pointerId) return;
      const dx = e.clientX - startX, dy = e.clientY - startY;
      if (!dragging) {
        if (Math.hypot(dx, dy) > 9) {
          window.clearTimeout(hold);
          suppressClick = true;
        }
        return;
      }
      place(Math.max(-rangeX(), Math.min(0, originX + dx)),
            Math.max(-rangeY(), Math.min(0, originY + dy)));
    }
    function finish(e?: PointerEvent) {
      if (pointer === null || (e && pointer !== e.pointerId)) return;
      window.clearTimeout(hold);
      pointer = null;
      if (dragging && e?.type === 'pointerup') {
        left = originX + e.clientX - startX < -rangeX() / 2;
        heightRatio = Math.max(0, Math.min(1, 1 + (originY + e.clientY - startY) / (rangeY() || 1)));
        try {
          localStorage.setItem(key, JSON.stringify({left, y: heightRatio}));
        } catch { /* Keep the current position in memory. */ }
      }
      dragging = false;
      button.style.cursor = 'pointer';
      button.style.scale = '';
      snap();
      wake();
    }
    function click(e: MouseEvent) {
      if (suppressClick && e.detail !== 0) {
        e.preventDefault();
        e.stopPropagation();
      }
      suppressClick = false;
    }
    function context(e: MouseEvent) { e.preventDefault(); }
    const controller = new AbortController();
    const options = {signal: controller.signal};
    button.addEventListener('pointerdown', down, options);
    button.addEventListener('pointermove', move, options);
    button.addEventListener('pointerup', finish, options);
    button.addEventListener('pointercancel', finish, options);
    button.addEventListener('lostpointercapture', finish, options);
    button.addEventListener('pointerenter', enter, options);
    button.addEventListener('pointerleave', leave, options);
    button.addEventListener('focus', wake, options);
    button.addEventListener('blur', leave, options);
    button.addEventListener('contextmenu', context, options);
    button.addEventListener('click', click, {...options, capture:true});
    window.addEventListener('scroll', fade, {...options, capture:true, passive:true});
    window.addEventListener('blur', () => finish(), options);
    const observer = new ResizeObserver(() => {
      if (!dragging) snap();
    });
    observer.observe(bounds);
    snap();
    wake();
    wakeRef.current = wake;
    return () => {
      controller.abort();
      observer.disconnect();
      window.clearTimeout(hold);
      window.clearTimeout(idle);
      wakeRef.current = null;
      dock.style.transform = '';
      for (const property of ['left', 'top', 'width', 'height']) {
        dock.style.removeProperty('--clock-panel-' + property);
      }
      button.style.opacity = '';
      button.style.scale = '';
      button.style.cursor = 'pointer';
    };
  }, [toggle]);
  // Opening/closing wakes the button without resetting the dock or its drag handlers.
  useEffect(() => {wakeRef.current?.();}, [shown]);
}

function Pomodoro() {
  const [shown,setShown] = React.useState(false);
  const [loaded,setLoaded] = React.useState(false);
  const toggle = React.useRef<HTMLButtonElement>(null);
  useClockDock(toggle, shown);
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
  return <aside aria-label="小龙番茄钟" style={{position:'fixed',pointerEvents:'none',left:'max(14px, env(safe-area-inset-left))',top:'max(18px, env(safe-area-inset-top))',right:'max(14px, env(safe-area-inset-right))',bottom:'max(18px, env(safe-area-inset-bottom))',zIndex:1001}}>
    <div style={{position:'absolute',right:0,bottom:0,pointerEvents:'auto'}}>
    {loaded && <iframe id="museum-clock" title="小龙番茄钟" src="/museum-clock/index.html" allow="autoplay"
      style={{position:'absolute',display:shown?'block':'none',left:'var(--clock-panel-left)',top:'var(--clock-panel-top)',width:'var(--clock-panel-width)',height:'var(--clock-panel-height)',maxWidth:'none',border:0,borderRadius:20,background:'#151b36',boxShadow:'0 12px 48px #12122a55'}}/>}
    <button ref={toggle} type="button" aria-label={shown?'收起番茄钟':'打开番茄钟'} aria-expanded={shown} aria-controls={loaded?'museum-clock':undefined}
      onClick={()=>{setLoaded(true);setShown(!shown);}}
      title={shown?'点击收起，长按拖动':'点击打开，长按拖动'}
      style={{position:'relative',zIndex:1,touchAction:'none',userSelect:'none',WebkitTouchCallout:'none',transition:'opacity 240ms, scale 120ms',display:'grid',placeItems:'center',width:54,height:54,padding:0,borderRadius:'50%',background:'#22274b',border:'2px solid #ada6e1',boxShadow:'0 5px 18px #17113240',cursor:'pointer'}}>
      <svg width="32" height="32" viewBox="0 0 16 16" aria-hidden="true">
       {shown?<path d="M4 4L12 12M12 4L4 12" stroke="#fff1cc" strokeWidth="1.3"/>:<g shapeRendering="crispEdges">
        <path fill="#f58797" d="M4 5h8v1h2v2h1v4h-2v2H3v-2H1V8h1V6h2z"/>
        <path fill="#ca5775" d="M3 12h9v-2h2V8h1v4h-2v2H3z"/>
        <path fill="#a4dc96" d="M7 1h2v3h4v1h-3v2H6V5H3V4h4z"/>
        <path fill="#ffe9bd" d="M3 8h2v2H3zM13 1h1v1h1v1h-1v1h-1V3h-1V2h1z"/>
       </g>}
      </svg>
    </button>
    </div>
  </aside>;
}
