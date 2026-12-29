// Read the single-line front matter written by the desk, including old plain scalars.
export function articleRecord(path,title,source){
  const header=source.split(/^---\s*$/m)[1]||'';
  function field(name){
    const raw=header.match(new RegExp('^'+name+':[ \\t]*(.*)$','m'))?.[1].trim()||'';
    if(raw.startsWith('"'))return JSON.parse(raw);
    return raw.replace(/^'(.*)'$/,'$1').replaceAll("''","'");
  }
  const slug=field('slug').replace(/^\//,'');
  if(!slug||!field('museum_hall'))throw Error('无法确认原稿编号，请核对文章头部。');
  return {path,title,slug,sourceSlug:slug,sourceNumber:field('specimen')||'0',
    hall:field('museum_hall'),category:field('category'),date:field('date')};
}

export function recount(catalog) {
  catalog.numbers={};
  for(const r of [...catalog.entries].sort((a,b)=>a.date.localeCompare(b.date)||Number(a.sourceNumber||a.number)-Number(b.sourceNumber||b.number)||(a.sourceSlug||a.slug).localeCompare(b.sourceSlug||b.slug))) {
    const key=r.hall+'/'+r.category;
    catalog.numbers[key]=(catalog.numbers[key]||0)+1;
    r.number=String(catalog.numbers[key]).padStart(3,'0');
    const index=catalog.categories[r.hall]?.indexOf(r.category)??-1;
    const code=catalog.categoryCodes?.[key] || (index>=0?'group'+(index+1):'general');
    r.slug=r.hall+'-'+code+'-'+r.number;
  }
}

export function numberWarning(catalog,path,replacement){
  const entries=catalog.entries.filter(r=>r.path!==path).map(r=>({...r}));
  if(replacement)entries.push({...replacement});
  recount({...catalog,entries});
  const old=new Map(catalog.entries.map(r=>[r.path,r.slug]));
  const changes=entries.filter(r=>old.has(r.path)&&old.get(r.path)!==r.slug);
  if(!changes.length)return '';
  return changes.length+' 篇文章将改号，旧编号链接可能指向其他文章。请用永久链接分享。\n'+
    changes.slice(0,6).map(r=>'《'+r.title+'》 '+old.get(r.path)+' → '+r.slug).join('\n')+
    (changes.length>6?'\n另有 '+(changes.length-6)+' 篇':'')+'\n继续提交？';
}

// Keep the source tie-breaker stable on edits. New entries follow all same-day peers.
export function previewNumber(catalog,editing,hall,category,date){
  const peers=catalog.entries.filter(r=>r.hall===hall&&r.category===category&&r.path!==editing?.path);
  const same=editing?.hall===hall&&editing.category===category&&editing.date===date;
  const today=peers.filter(r=>r.date===date);
  const sourceNumber=same ? editing.sourceNumber||editing.number :
    String(1+Math.max(0,...today.map(r=>Number(r.sourceNumber||r.number)))).padStart(3,'0');
  const candidate={hall,category,date,sourceNumber,sourceSlug:editing?.sourceSlug||editing?.slug||'new'};
  recount({...catalog,entries:[...peers.map(r=>({...r})),candidate]});
  return {number:candidate.number,sourceNumber};
}

export async function permanentLink(record){
  const key='/'+(record.sourceSlug||record.slug);
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  return '/s/'+Array.from(new Uint8Array(bytes,0,8),b=>b.toString(16).padStart(2,'0')).join('')+'/';
}
