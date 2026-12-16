import React from 'react';
import type {HallId} from '../data/museum';

export default function HallArtwork({hall}: {hall: HallId}) {
  return <svg className="hall-artwork" viewBox="0 0 240 180" fill="none" aria-hidden="true">
    <g stroke="currentColor" opacity=".43" strokeWidth=".8">
      <circle cx="120" cy="90" r="82" strokeDasharray="1 4"/>
      <path d="M120 2v12m0 152v12M32 90h12m152 0h12"/>
    </g>
    {hall === 'strata' && <path fill="currentColor" opacity=".15" d="M18 100L72 52L130 80L181 43L224 69v12L181 55L130 92L72 64L18 112ZM18 136L72 88L130 116L181 79L224 105v12L181 91L130 128L72 100L18 148Z"/>}
    {hall === 'wild' && <g stroke="currentColor" opacity=".65">
      <path d="M138 107l3-26m-3 26 27-9m-16-11 4-27m-4 27 23-8m-12-11 14-6M104 104l-4-24m4 24-23-5m9-9-4-17m4 17-17-4"/>
      <path fill="currentColor" opacity=".25" d="M119 137L168 53L119 141C172 126 192 86 185 24Q176 87 119 137M119 118L67 70Q83 123 119 123Z"/>
    </g>}
    {hall === 'amber' && <path fill="currentColor" opacity=".16" d="M34 65L87 22L69 68L54 132ZM155 17L206 65L167 63ZM156 117L190 140L124 163ZM69 68L105 48L167 63Z"/>}
    {hall === 'fragments' && <path fill="currentColor" opacity=".18" d="M38 105L57 86L103 117L63 146ZM123 35L167 24L186 67ZM128 113L213 142L156 157Z"/>}
    {hall === 'strata' && <g stroke="currentColor" strokeWidth="1.2">{[0,1,2,3,4,5].map(i => <path key={i} d={`M18 ${88+i*12} L72 ${40+i*12} L130 ${68+i*12} L181 ${31+i*12} L224 ${57+i*12}`} />)}</g>}
    {hall === 'wild' && <g stroke="currentColor" strokeWidth="1.3"><path d="M119 157C120 110 140 64 185 24C192 86 172 126 119 137M121 123C83 123 49 94 47 52C94 53 119 81 125 110M119 141L168 53M119 118L67 70"/></g>}
    {hall === 'amber' && <g stroke="currentColor" strokeWidth="1.2"><path d="M87 22L155 17L206 65L190 140L124 163L54 132L34 65Z"/><path d="M87 22L69 68L54 132M155 17L167 63L206 65M190 140L156 117L124 163M69 68L105 48L167 63L156 117L100 131L69 68Z"/><path d="M119 113C88 96 90 67 118 67C145 67 150 94 130 98C111 103 106 85 118 82" strokeWidth="2"/></g>}
    {hall === 'fragments' && <g stroke="currentColor" strokeWidth="1.2"><path d="M38 105L84 59L103 117L63 146ZM123 35L167 24L186 67L142 87ZM128 113L180 93L213 142L156 157Z"/><path d="M57 86L83 104M143 48L166 65M152 125L180 139M83 28L88 34M207 80L214 82M105 153L110 159"/></g>}
  </svg>;
}
