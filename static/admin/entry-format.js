function formatBlock(text,preview,notes){
  const fragment=document.createDocumentFragment();
  let group,previous;
  const lines=text.split('\n').map(line=>{
    line=line.replace(/^(#{1,6})(?=[^\s#])/u,'$1 ');
    const [,prefix='',body]=line.match(/^(#{1,6}\s+|>\s?|[-+*]\s+|\d{1,9}\.\s+)?(.*)$/);
    const type=prefix.startsWith('#')?'h'+prefix.trim().length:prefix.startsWith('>')?'blockquote':
      !prefix?'p':/^\d/.test(prefix)?'ol':'ul';
    const list=type==='ol'||type==='ul';
    if(type!==previous||type.startsWith('h')){
      group=document.createElement(type);
      fragment.append(group);
      if(type==='ol') group.start=parseInt(prefix,10);
    }else if(!list)group.append(document.createElement('br'));
    previous=type;
    const target=list?group.appendChild(document.createElement('li')):group;
    const formatted=body.split(/(\*\*[^*\n]+\*\*)/).map((s,i)=>{
      const bold=i%2===1;
      const raw=bold?s.slice(2,-2):s;
      const container=bold?target.appendChild(document.createElement('strong')):target;
      const value=raw.split(/(\[\^note-\d+\])/).map(part=>{
        const note=notes.get(part.slice(2,-1));
        if(part.startsWith('[^') && note){
          if(preview) container.append(previewFootnote(note));
          return part;
        }
        if(preview) container.append(part);
        return escapeText(part);
      }).join('');
      return bold?'**'+value+'**':value;
    }).join('');
    return {type,line:prefix+formatted};
  });
  if(preview) return fragment;
  return lines.map(({type,line},i)=>{
    const last=lines[i-1]?.type;
    return (!i?'':last!==type?'\n\n':type==='p'||type==='blockquote'?'  \n':'\n')+line;
  }).join('');
}

function escapeText(s) {
  return s.replace(/^[a-zA-Z]|[!-/:-@\x5b-\x60{-~]/g, c=>'&#'+c.charCodeAt(0)+';');
}

function formatNoteDate(date){
  const [year,month,day]=date.split('-').map(Number);
  return year+' 年 '+month+' 月 '+day+' 日';
}

function noteFromSource(source){
  const end=source.indexOf('\n---\n',4);
  if(end<0) return {noteEditable:false};
  const header=source.slice(0,end);
  const notes=[...header.matchAll(/^curator_note:[ \t]*(.*)$/gm)];
  const dates=[...header.matchAll(/^curator_note_date:[ \t]*(.*)$/gm)];
  if(!notes.length && !dates.length) return {noteEditable:true,note:'',noteDate:''};
  if(notes.length!==1 || dates.length!==1) return {noteEditable:false};
  try {
    const note=JSON.parse(notes[0][1]);
    const noteDate=JSON.parse(dates[0][1]);
    if(typeof note==='string' && typeof noteDate==='string' && /^\d{4}-\d{2}-\d{2}$/.test(noteDate)){
      return {noteEditable:true,note,noteDate};
    }
  }catch {}
  return {noteEditable:false};
}

const noteReference=/\[\^(note-\d+)\]/g;
const noteDefinition=/^\[\^(note-\d+)\]:[ \t]+(\d{4}-\d{2}-\d{2})[ \t]+(.+)$/gm;
const noteTail=/(?:\n{2,}\[\^note-\d+\]:[ \t]+\d{4}-\d{2}-\d{2}[ \t]+[^\n]+)+\n*$/;

function validNoteDate(date){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed=new Date(date+'T00:00:00Z');
  return !Number.isNaN(parsed.getTime())&&parsed.toISOString().slice(0,10)===date;
}

function readNoteDefinitions(body){
  const notes=new Map();
  const main=body.replace(noteDefinition,(_,id,date,text)=>{
    notes.set(id,{id,date,text:text.trim(),number:0});
    return '';
  }).trim();
  let number=0;
  for(const match of main.matchAll(noteReference)){
    const note=notes.get(match[1]);
    if(note&&!note.number) note.number=++number;
  }
  return {main,notes};
}

function validDraftNotes(body,notes){
  const {main}=readNoteDefinitions(body);
  const definitionCount=[...body.matchAll(/^\[\^note-\d+\]:/gm)].length;
  return definitionCount===notes.size && [...notes.values()].every(note=>note.number && validNoteDate(note.date)) &&
    [...main.matchAll(noteReference)].every(match=>notes.has(match[1]));
}

function noteDefinitions(notes){
  const definitions=[...notes.values()].filter(note=>note.number)
    .map(note=>'[^'+note.id+']: '+note.date+' '+escapeText(note.text));
  return definitions.length?'\n\n'+definitions.join('\n\n'):'';
}

function previewFootnote(note){
  const group=document.createElement('span'),trigger=document.createElement('button'),text=document.createElement('span');
  trigger.type='button';
  trigger.className='footnote-preview';
  trigger.textContent=String(note.number);
  trigger.setAttribute('aria-label','补记 '+note.number+'，'+formatNoteDate(note.date));
  trigger.setAttribute('aria-expanded','false');
  text.className='footnote-preview-text';
  text.hidden=true;
  text.textContent=formatNoteDate(note.date)+'补记　'+note.text;
  trigger.onclick=()=>{
    text.hidden=!text.hidden;
    trigger.setAttribute('aria-expanded',String(!text.hidden));
  };
  group.append(trigger,text);
  return group;
}

function withoutReferences(body,notes){
  let plain='',cursor=0;
  const references=[];
  for(const match of body.matchAll(noteReference)){
    if(!notes.has(match[1])) continue;
    plain+=body.slice(cursor,match.index);
    references.push({offset:plain.length,marker:match[0]});
    cursor=match.index+match[0].length;
  }
  return {plain:plain+body.slice(cursor),references};
}

const entryImage=/!\[[^\n]*?\]\((\/img\/entries\/[\w.-]+)\)/g;
const entityPattern=/&#(\d{1,7});/g;
function decodeEntities(text){
  return text.replace(entityPattern,(entity,code)=>+code<=0x10ffff?String.fromCodePoint(+code):entity);
}

// Match the editor's plain-text view to source offsets without rewriting the
// author's spacing, Markdown or image links when only a note is changed.
function sourceOffsets(raw){
  const tokens=/!\[[^\n]*?\]\((\/img\/entries\/[\w.-]+)\)|^<hr[ \t]*\/>$| +(?=\n)|&#\d{1,7};/gm;
  let text='',cursor=0,image=0;
  const offsets=[0];
  function literal(end){
    while(cursor<end){
      text+=raw[cursor++];
      offsets.push(cursor);
    }
  }
  for(const token of raw.matchAll(tokens)){
    literal(token.index);
    cursor=token.index+token[0].length;
    if(token[0].startsWith(' ')) continue;
    const visible=token[1]?'[图片'+(++image)+']':token[0].startsWith('<hr')?'[分隔线]':decodeEntities(token[0]);
    text+=visible;
    for(let i=0;i<visible.length;i++) offsets.push(cursor);
  }
  literal(raw.length);
  const leading=text.length-text.trimStart().length;
  const plain=text.trim();
  return {plain,offsets:offsets.slice(leading,leading+plain.length+1)};
}


export { formatBlock, escapeText, noteFromSource, noteTail, validNoteDate, readNoteDefinitions, validDraftNotes, noteDefinitions, withoutReferences, entryImage, decodeEntities, sourceOffsets };
