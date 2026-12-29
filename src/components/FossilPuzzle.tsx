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
  M 39 352
  Q 9 351 10 383 C 15 510 5 627 11 731
  C 14 795 60 741 104 749
  C 190 764 178 895 96 890
  C 53 888 13 837 10 907
  C 5 1021 16 1138 10 1240 Q 9 1270 41 1271
  C 195 1277 368 1257 504 1266
  C 568 1270 514 1312 524 1351
  C 544 1427 674 1412 665 1334
  C 660 1295 613 1261 687 1263
  C 785 1266 851 1274 931 1269 Q 962 1267 961 1236
  C 954 1014 970 779 960 568
  C 957 504 920 553 881 545
  C 809 530 818 415 894 423
  C 935 427 961 468 961 399
  L 961 380 Q 961 350 931 351
  C 770 355 637 344 498 350
  C 430 353 480 306 469 268
  C 448 194 317 212 330 292
  C 336 330 382 362 306 358
  C 205 352 124 357 39 352 Z`;

export default function FossilPuzzle({leaving = false}: {leaving?: boolean}) {
  const root = useBaseUrl('/img/');
  const id = `fossil-${useId().replace(/:/g,'')}`;
  return <div className={`specimen-picture fossil-puzzle${leaving ? ' is-leaving' : ''}`}>
    <svg className="specimen-image" viewBox="-10 207 991 1218" role="img" aria-label="旧纸与蓝色拓印中的恐龙化石，入馆时化为拼图散去">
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
