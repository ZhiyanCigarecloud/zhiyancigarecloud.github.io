import React, {useId} from 'react';
import useBaseUrl from '@docusaurus/useBaseUrl';

export const FOSSIL_EXIT_MS = 1200;
const xs = [0, 242, 485, 728, 971];
const ys = [0, 404, 809, 1214, 1619];

// Shared boundary curves let adjacent pieces fit exactly.
function edge(ax: number, ay: number, bx: number, by: number, tab: number) {
  const dx = bx-ax, dy = by-ay, length = Math.hypot(dx,dy);
  const nx = -dy/length*38*tab, ny = dx/length*38*tab;
  const p = (t: number, depth = 0) => `${ax+dx*t+nx*depth},${ay+dy*t+ny*depth}`;
  return tab ? `L${p(.35)} C${p(.46)} ${p(.34,1)} ${p(.5,1)} C${p(.66,1)} ${p(.54)} ${p(.65)} L${bx},${by}` : `L${bx},${by}`;
}
function outline(c: number, r: number) {
  const l=xs[c], right=xs[c+1], t=ys[r], b=ys[r+1];
  return `M${l},${t} ${edge(l,t,right,t,r ? -1:0)} ${edge(right,t,right,b,c<3 ? 1:0)} ${edge(right,b,l,b,r<3 ? 1:0)} ${edge(l,b,l,t,c ? -1:0)} Z`;
}
// Keep the right socket above the jaw and the lower tab clear of the caption.
const silhouette = `
  M 32 365 Q 8 365 8 391
  L 8 737 C 8 799 47 745 92 749
  C 190 757 182 912 88 904 C 46 901 8 855 8 918
  L 8 1244 Q 8 1270 35 1270
  L 493 1270 C 555 1270 505 1315 509 1354
  C 518 1444 671 1442 664 1348 C 661 1308 619 1270 677 1270
  L 935 1270 Q 963 1270 963 1242
  L 963 568 C 963 515 923 557 888 554
  C 803 548 805 416 891 418 C 928 419 963 462 963 405
  L 963 383 Q 963 354 936 354
  L 475 354 C 419 354 464 312 461 272
  C 454 181 300 184 307 280 C 310 320 356 363 295 363 Z`;

export default function FossilPuzzle({leaving = false}: {leaving?: boolean}) {
  const root = useBaseUrl('/img/');
  const id = `fossil-${useId().replace(/:/g,'')}`;
  return <div className={`specimen-picture fossil-puzzle${leaving ? ' is-leaving' : ''}`}>
    <svg className="specimen-image" viewBox="0 195 971 1235" role="img" aria-label="旧纸与蓝色拓印中的恐龙化石，入馆时化为拼图散去">
      <defs>
        <clipPath id={`${id}-edge`}><path d={silhouette} /></clipPath>
        <image id={`${id}-photo`} href={`${root}fossil.webp`} width="971" height="1619" />
        <g id={`${id}-cut`} clipPath={`url(#${id}-edge)`}><use href={`#${id}-photo`} /></g>
        {Array.from({length:16}, (_,i) => <clipPath key={i} id={`${id}-${i}`}><path d={outline(i%4,Math.floor(i/4))} /></clipPath>)}
      </defs>
      <use href={`#${id}-cut`} className="fossil-whole" />
      {Array.from({length:16}, (_,i) => {
        const c=i%4, r=Math.floor(i/4);
        const style = {'--piece-x':`${(c-1.5)*125}px`, '--piece-y':`${(r-1.5)*95}px`, '--piece-turn':`${(i%2 ? 1:-1)*(7+i%5*3)}deg`, '--piece-delay':`${((c*3+r*5)%7)*30}ms`} as React.CSSProperties;
        return <g key={i} className="fossil-piece" style={style}><use href={`#${id}-cut`} clipPath={`url(#${id}-${i})`} /></g>;
      })}
    </svg>
  </div>;
}
