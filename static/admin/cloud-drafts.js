import {privatePhoto} from './privacy.js';
export const cloudRepository = 'ZhiyanCigarecloud/museum-private-drafts';
const root = '/repos/' + cloudRepository;
const directory = '/contents/drafts-v1';
const validId = id => /^(?:current|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/.test(id);
const imagePath = /^\/img\/entries\/[\w.-]+$/;
const imageTypes = new Set(['image/jpeg','image/png','image/webp']);

async function privateRequest(token,path,{method='GET',data,raw=false,signal}={}){
  const response=await fetch('https://api.github.com'+root+path,{
    method,signal,redirect:'error',cache:'no-store',credentials:'omit',
    headers:{
      Authorization:'Bearer '+token,
      Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json',
      'Content-Type':'application/json',
    },
    body:data===undefined?undefined:JSON.stringify(data),
  });
  if(!response.ok){
    const error=Error('私有草稿同步暂不可用（'+response.status+'）。本机草稿仍会保存。');
    error.status=response.status;
    throw error;
  }
  return response.json();
}

async function assertPrivate(token,signal){
  let repo;
  try {repo=await privateRequest(token,'',{signal});}
  catch(error){
    if(error.status===403 || error.status===404) throw Error('令牌无法访问私有草稿仓库。请把该私有仓库加入令牌授权范围。');
    throw error;
  }
  if(repo.full_name?.toLowerCase()!==cloudRepository.toLowerCase() ||
    repo.private!==true || repo.visibility!=='private' || repo.fork || repo.archived ||
    repo.has_pages!==false || !repo.permissions?.push){
    throw Error('无法确认草稿仓库是可写且未启用 Pages 的私有仓库，已暂停同步。');
  }
}

export async function remoteDraftIndex(token,signal){
  await assertPrivate(token,signal);
  let files;
  try {files=await privateRequest(token,directory,{signal});}
  catch(error){if(error.status===404) return new Map();throw error;}
  if(!Array.isArray(files)||files.length>=1000) throw Error('无法完整读取私有草稿目录，已暂停同步。');
  return new Map(files.filter(file=>file.type==='file'&&file.name.endsWith('.json')&&validId(file.name.slice(0,-5)))
    .map(file=>[file.name.slice(0,-5),file.sha]));
}

function encodeBlob(blob){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result).split(',')[1]);
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function downloadDraft(token,id,sha,signal){
  if(!validId(id)||!/^[a-f0-9]{40}$/.test(sha)) throw Error('未能识别私有草稿。');
  const blob=await privateRequest(token,'/git/blobs/'+sha,{raw:true,signal});
  if(blob.version!==1 || blob.id!==id || typeof blob.revision!=='string') throw Error('私有草稿格式异常。');
  if(blob.deleted===true) return {revision:blob.revision,deleted:true};
  const draft=blob.draft;
  if(!draft || typeof draft.title!=='string' || typeof draft.body!=='string' ||
    !['amber','strata','wild','fragments'].includes(draft.hall) || !Array.isArray(draft.images)){
    throw Error('私有草稿格式异常。');
  }
  const images=draft.images.map(([marker,photo])=>{
    if(!/^\[图片\d+\]$/.test(marker)||!photo||(!photo.data&&!imagePath.test(photo.path||''))){
      throw Error('私有草稿的配图格式异常。');
    }
    const path=imagePath.test(photo.path||'')?photo.path:undefined;
    if(!photo.data) return [marker,{path}];
    if(!imageTypes.has(photo.type)) throw Error('私有草稿的图片格式不受支持。');
    const bytes=Uint8Array.from(atob(photo.data),c=>c.charCodeAt(0));
    return [marker,{path,blob:new Blob([bytes],{type:photo.type})}];
  });
  return {...draft,revision:blob.revision,images};
}

export async function uploadDraft(token,id,draft,sha,signal){
  if(!validId(id)) throw Error('未能识别要同步的草稿。');
  let payload={version:1,id,revision:draft.revision,deleted:draft.deleted===true};
  if(!draft.deleted){
    const images=await Promise.all(draft.images.map(async ([marker,photo])=>[marker,{
      path:photo.path,type:photo.blob?.type,data:photo.blob?await encodeBlob(await privatePhoto(photo.blob)):undefined,
    }]));
    const {title,body,hall,category,date,original,submitted,conflict,curatorNote,curatorNoteDate}=draft;
    payload.draft={title,body,hall,category,date,original,submitted,conflict,curatorNote,curatorNoteDate,images};
  }
  const packed=new Blob([JSON.stringify(payload)],{type:'application/json'});
  if(packed.size>45_000_000) throw Error('这篇草稿的配图过大，暂时只能保存在本机。');
  const content=await encodeBlob(packed);
  await assertPrivate(token,signal);
  const result=await privateRequest(token,directory+'/'+id+'.json',{
    method:'PUT',signal,data:{message:draft.deleted?'Remove private draft':'Save private draft',content,...(sha?{sha}:{})},
  });
  return result.content.sha;
}
