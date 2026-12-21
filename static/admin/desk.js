import {remoteDraftIndex,downloadDraft,uploadDraft} from './cloud-drafts.js?v=dated-note20261221';

if (window.top !== window.self || !window.isSecureContext) {
  document.body.replaceChildren('请通过 HTTPS 在独立窗口中打开馆长工作台。');
  throw Error('Secure top-level page required');
}
const $ = id => document.getElementById(id);
const halls = {
  strata:'地层馆', wild:'野外馆', amber:'琥珀馆', fragments:'碎屑馆'
};
const owner = 'ZhiyanCigarecloud';
const repo = '/repos/' + owner + '/zhiyancigarecloud.github.io';
let token = '', catalog, busy = false, dirty = false, editing = null;
const photos = new Map();
const recentImages = new Map();
const status = message => $('status').textContent = message;
const value = id => $(id).value.trim();

async function api(path, data, method = 'POST') {
  const response = await fetch('https://api.github.com' + path, {
    method: data ? method : 'GET', redirect:'error', cache:'no-store', credentials:'omit',
    headers:{Authorization:'Bearer ' + token, Accept:'application/vnd.github+json', 'Content-Type':'application/json'},
    body: data ? JSON.stringify(data) : undefined
  });
  if (!response.ok) {
    const error = Error(({
    401:'令牌已过期或无效，请重新登录。',403:'请检查令牌的仓库范围、Contents 写入权限及请求限额。',
    409:'网站已有更新，请重新核对编号。',422:'提交未通过，请检查主分支是否已更新。'
    })[response.status] || 'GitHub 请求失败（' + response.status + '），请稍后重试。');
    error.httpStatus = response.status;
    throw error;
  }
  return response.json();
}
async function deployedCatalog() {
  const res = await fetch('catalog.json', {cache:'no-store'});
  if (!res.ok) throw Error('无法读取馆藏目录。');
  const latest = await res.json();
  if (!latest.sha || !latest.categories || !latest.entries) throw Error('请等待工作台部署完成后刷新。');
  return latest;
}
function useCatalog(latest, preferred) {
  catalog = latest;
  recount();
  categories(preferred);
}
async function sync() {
  useCatalog(await deployedCatalog(),value('category') || '诗歌');
}
const activeDraftSetting='museum.activeDraft';
let draftDatabase, activeDraftId=null, draftRevision=null, draftSaved=false, draftPending=0;
let draftQueue=Promise.resolve();
let draftChange=0;

function draftSummary(id, snapshot, revision){
  return {
    id,revision,title:snapshot.title.trim(),hall:snapshot.hall,category:snapshot.category,
    imageCount:snapshot.images.length,updatedAt:Date.now(),isEdit:!!snapshot.original,conflict:!!snapshot.conflict,
  };
}

function openDraftDatabase(){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('museum.drafts',3);
    request.onupgradeneeded=event=>{
      const db=request.result;
      if(!db.objectStoreNames.contains('drafts')) db.createObjectStore('drafts');
      const index=db.objectStoreNames.contains('draftIndex')?
        request.transaction.objectStore('draftIndex'):db.createObjectStore('draftIndex',{keyPath:'id'});
      if(!db.objectStoreNames.contains('login')) db.createObjectStore('login');
      db.createObjectStore('draftCloud',{keyPath:'id'});
      if(event.oldVersion===1){
        const old=request.transaction.objectStore('drafts').get('current');
        old.onsuccess=()=>{
          if(old.result) index.put(draftSummary('current',old.result,old.result.revision));
        };
      }
    };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(Error('请关闭旧版工作台标签页，释放本机草稿库。'));
  });
}

function readStored(db, name, key){
  return new Promise((resolve,reject)=>{
    const store=db.transaction(name).objectStore(name);
    const request=key===undefined?store.getAll():store.get(key);
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}

function rememberDraft(id){
  try {
    if(id) localStorage.setItem(activeDraftSetting,id);
    else localStorage.removeItem(activeDraftSetting);
  } catch {}
}

function updateDraft(id,snapshot,expectedRevision){
  const revision=crypto.randomUUID();
  return new Promise((resolve,reject)=>{
    const transaction=draftDatabase.transaction(['drafts','draftIndex','draftCloud'],'readwrite');
    const store=transaction.objectStore('drafts');
    const index=transaction.objectStore('draftIndex');
    const previous=store.get(id);
    let conflict=false;
    previous.onsuccess=()=>{
      if((previous.result?.revision ?? null)!==expectedRevision){
        conflict=true;
        transaction.abort();
      }else if(snapshot){
        store.put({...snapshot,revision},id);
        index.put(draftSummary(id,snapshot,revision));
      }else{
        const cloud=transaction.objectStore('draftCloud');
        const cached=cloud.get(id);
        cached.onsuccess=()=>cloud.put({...cached.result,id,deleteRevision:revision,deletedLocalRevision:previous.result?.revision});
        store.delete(id);
        index.delete(id);
      }
    };
    transaction.oncomplete=()=>resolve(snapshot?revision:null);
    transaction.onabort=()=>reject(conflict?
      Error('这篇草稿已在另一个标签页修改或删除。此页内容仍在。'):
      Error('本机草稿保存失败，请检查浏览器的存储权限或可用空间。'));
  });
}

function draftMessage(message){
  if($('draftStatus').textContent!==message) $('draftStatus').textContent=message;
}

function queueDraft(snapshot){
  if(snapshot && !activeDraftId) activeDraftId=crypto.randomUUID();
  const id=activeDraftId;
  if(!id) return draftQueue;
  const change=++draftChange;
  draftPending++;
  draftSaved=false;
  if(snapshot) draftMessage('正在保存本机草稿…');
  draftQueue=draftQueue.then(async()=>{
    try {
      if(!draftDatabase) throw Error('无法使用本机草稿存储，当前稿件仍在此页。');
      draftRevision=await updateDraft(id,snapshot,draftRevision);
      scheduleCloud();
      if(snapshot) rememberDraft(id);
      else {
        activeDraftId=null;
        rememberDraft(null);
      }
      if(change===draftChange){
        draftSaved=!!snapshot;
        draftMessage(snapshot?'草稿已保存到此浏览器':'草稿自动保存在此浏览器');
      }
    }catch(error){
      if(change===draftChange) draftMessage(error.message);
    }finally{
      draftPending--;
    }
  });
  return draftQueue;
}

function saveDraft(){
  dirty=true;
  const title=$('title').value, body=$('body').value;
  const curatorNote=$('curatorNote').value, curatorNoteDate=$('curatorNoteDate').value;
  const text=[title,body,curatorNote].join('\n');
  if((token&&text.includes(token))||/\b(?:github_pat_|gh[pousr]_)[A-Za-z0-9_]{20,}/.test(text)){
    draftChange++;
    draftSaved=false;
    draftMessage('草稿含有 GitHub 令牌，请移除后再自动保存。');
    return;
  }
  const markers=new Set(body.match(/\[图片\d+\]/g)||[]);
  const images=[...photos].filter(([marker])=>markers.has(marker))
    .map(([marker,{blob,path,upload}])=>[marker,{blob,path,upload}]);
  queueDraft({
    title,body,curatorNote,curatorNoteDate,hall:value('hall'),category:value('category'),date:$('date').value,
    images,original:editing&&{record:editing.record,source:editing.source,baseSha:editing.baseSha},
  });
}

function openSavedDraft(id,savedDraft){
  const original=savedDraft.original;
  if(original) validPath(original.record);
  clearEditor();
  activeDraftId=id;
  draftRevision=savedDraft.revision;
  if(original){
    const {record,source,baseSha}=original;
    showEditing(record,readEntry(record,source),baseSha);
  }
  $('hall').value=savedDraft.hall;
  categories(savedDraft.category);
  if(savedDraft.category && value('category')!==savedDraft.category){
    const placeholder=new Option('请选择分类',createOption,true,true);
    placeholder.disabled=true;
    $('category').prepend(placeholder);
  }
  $('title').value=savedDraft.title;
  $('body').value=savedDraft.body;
  $('date').value=savedDraft.date;
  if(!editing?.special && typeof savedDraft.curatorNote==='string'){
    $('curatorNote').value=savedDraft.curatorNote;
    $('curatorNoteDate').value=savedDraft.curatorNoteDate||localToday();
    $('curatorNoteEditor').open=!!savedDraft.curatorNote;
    $('curatorNoteEditor').hidden=!savedDraft.curatorNote;
  }
  for(const photo of photos.values()) if(photo.url.startsWith('blob:')) URL.revokeObjectURL(photo.url);
  photos.clear();
  for(const [marker,photo] of savedDraft.images){
    photos.set(marker,{...photo,url:photo.blob?URL.createObjectURL(photo.blob):photo.path});
  }
  dirty=draftSaved=true;
  rememberDraft(id);
  draftMessage(photos.size?'已恢复本机草稿和配图':'已恢复本机草稿');
  render();
}

async function restoreDraft(){
  if(!draftDatabase){
    draftMessage('无法读取本机草稿存储，暂时无法自动保存。');
    return;
  }
  try {
    const list=await readStored(draftDatabase,'draftIndex');
    let preferred;
    try {preferred=localStorage.getItem(activeDraftSetting);} catch {}
    const next=list.find(row=>row.id===preferred) || list.sort((a,b)=>b.updatedAt-a.updatedAt)[0];
    if(next){
      const snapshot=await readStored(draftDatabase,'drafts',next.id);
      if(snapshot) openSavedDraft(next.id,snapshot);
    }
  }catch{
    draftMessage('无法恢复本机草稿。请从草稿列表重试。');
  }
}

async function preserveDraft(){
  await draftQueue;
  if(!dirty || draftSaved) return true;
  saveDraft();
  await draftQueue;
  if(draftSaved) return true;
  status('当前草稿还未保存，已保留在编辑区。请处理草稿状态提示后再切换。');
  return false;
}

async function renderDraftList(){
  const rows=$('draftRows');
  rows.replaceChildren();
  if(!draftDatabase) throw Error('当前浏览器无法读取本机草稿。');
  const list=await readStored(draftDatabase,'draftIndex');
  list.sort((a,b)=>b.updatedAt-a.updatedAt);
  $('draftListStatus').textContent=list.length?'共 '+list.length+' 篇 · 按最近编辑排序':'还没有草稿。开始写作后，草稿会自动出现在这里。';
  const formatTime=new Intl.DateTimeFormat('zh-CN',{dateStyle:'short',timeStyle:'short'});
  for(const row of list){
    const item=document.createElement('div'),info=document.createElement('div');
    const title=document.createElement('strong'),meta=document.createElement('small');
    item.className='record';
    title.textContent=row.title||'未命名草稿';
    const labels=[halls[row.hall],displayName(row.hall,row.category),row.isEdit?'馆藏修改':'新增馆藏',
      row.imageCount+' 张图',row.conflict?'并发修改副本':'',formatTime.format(row.updatedAt)];
    meta.textContent=labels.filter(Boolean).join(' · ');
    info.append(title,meta);
    const open=document.createElement('button'),remove=document.createElement('button');
    open.textContent=row.id===activeDraftId?'正在编辑':'继续编辑';
    open.disabled=row.id===activeDraftId;
    open.onclick=()=>switchDraft(row.id);
    remove.textContent='删除';
    remove.className='danger';
    remove.onclick=()=>removeLocalDraft(row);
    item.append(info,open,remove);
    rows.append(item);
  }
}

async function switchDraft(id){
  if(busy) return;
  busy=true;
  try {
    if(!await preserveDraft()){
      $('draftList').close();
      return;
    }
    const snapshot=await readStored(draftDatabase,'drafts',id);
    if(!snapshot) throw Error('这篇草稿已在另一个标签页删除。');
    openSavedDraft(id,snapshot);
    $('draftList').close();
    $('title').focus();
  }catch(error){
    $('draftListStatus').textContent=error.message;
  }finally{busy=false;}
}

async function removeLocalDraft(row){
  if(busy || !confirm('删除本机草稿《'+(row.title||'未命名草稿')+'》和其中的配图？')) return;
  busy=true;
  try {
    await draftQueue;
    await updateDraft(row.id,null,row.id===activeDraftId?draftRevision:row.revision);
    scheduleCloud();
    if(row.id===activeDraftId) blankEditor();
    await renderDraftList();
  }catch(error){
    $('draftListStatus').textContent=error.message;
  }finally{busy=false;}
}

$('showDrafts').onclick=async()=>{
  if(busy) return;
  busy=true;
  $('draftList').showModal();
  try {
    await draftQueue;
    await renderDraftList();
  }catch(error){
    $('draftListStatus').textContent=error.message;
  }finally{busy=false;}
};
$('closeDrafts').onclick=()=>{if(!busy)$('draftList').close();};
$('draftList').oncancel=event=>{if(busy)event.preventDefault();};

let cloudTimer,cloudJob,cloudController;
let cloudConflict=false;

function scheduleCloud(delay=2200){
  clearTimeout(cloudTimer);
  if(token && draftDatabase) cloudTimer=setTimeout(()=>syncCloud(),delay);
}

function writeCloudState(id,sha,revision){
  return new Promise((resolve,reject)=>{
    const transaction=draftDatabase.transaction('draftCloud','readwrite');
    const store=transaction.objectStore('draftCloud');
    const previous=store.get(id);
    previous.onsuccess=()=>{
      const state=previous.result;
      const pending=state?.deleteRevision && state.deleteRevision!==revision;
      store.put({id,sha,revision,...(pending?{
        deleteRevision:state.deleteRevision,deletedLocalRevision:state.deletedLocalRevision,
      }:{})});
    };
    transaction.oncomplete=()=>resolve();
    transaction.onabort=()=>reject(transaction.error);
  });
}

function cloudVersion(state){
  return [state?.sha,state?.revision,state?.deleteRevision].join('/');
}

async function adoptRemote(id,sha,remote,observed,known,fork){
  if(id===activeDraftId && (busy || !draftSaved)) return false;
  const copy=fork?{...observed,revision:crypto.randomUUID(),conflict:true}:null;
  const copyId=copy?crypto.randomUUID():null;
  const applied=await new Promise((resolve,reject)=>{
    const tx=draftDatabase.transaction(['drafts','draftIndex','draftCloud'],'readwrite');
    const drafts=tx.objectStore('drafts'),index=tx.objectStore('draftIndex'),metadata=tx.objectStore('draftCloud');
    const localRead=drafts.get(id),stateRead=metadata.get(id);
    let committed=false;
    stateRead.onsuccess=()=>{
      if(localRead.result?.revision!==observed?.revision || cloudVersion(stateRead.result)!==cloudVersion(known)) return;
      if(copy){
        drafts.put(copy,copyId);
        index.put(draftSummary(copyId,copy,copy.revision));
      }
      if(remote.deleted){
        drafts.delete(id);
        index.delete(id);
      }else{
        drafts.put(remote,id);
        index.put(draftSummary(id,remote,remote.revision));
      }
      metadata.put({id,sha,revision:remote.revision});
      committed=true;
    };
    tx.oncomplete=()=>resolve(committed);
    tx.onabort=()=>reject(tx.error);
  });
  if(!applied) return false;
  if(id===activeDraftId && !busy && draftSaved && draftRevision===observed?.revision){
    if(copy) openSavedDraft(copyId,copy);
    else if(remote.deleted) blankEditor();
    else openSavedDraft(id,remote);
  }
  if(copy){
    cloudConflict=true;
    scheduleCloud(1000);
  }
  return true;
}

async function reconcileDrafts(sessionToken,signal){
  const remote=await remoteDraftIndex(sessionToken,signal);
  const [summaries,knownStates]=await Promise.all([
    readStored(draftDatabase,'draftIndex'),readStored(draftDatabase,'draftCloud'),
  ]);
  const local=new Map(summaries.map(row=>[row.id,row]));
  const known=new Map(knownStates.map(row=>[row.id,row]));
  const ids=new Set([...remote.keys(),...local.keys(),...knownStates.filter(row=>row.deleteRevision).map(row=>row.id)]);
  let pending=false;
  for(const id of ids){
    if(signal.aborted) return false;
    const sha=remote.get(id),state=known.get(id),summary=local.get(id);
    const removed=!!state?.deleteRevision&&!summary;
    if(sha===state?.sha && !removed && (!summary||summary.revision===state?.revision)) continue;
    if(id===activeDraftId && !draftSaved){pending=true;continue;}
    const snapshot=summary && await readStored(draftDatabase,'drafts',id);
    if(summary && snapshot?.revision!==summary.revision){pending=true;continue;}
    const outbound=removed?{deleted:true,revision:state.deleteRevision}:snapshot;
    if(sha && sha!==state?.sha){
      const incoming=await downloadDraft(sessionToken,id,sha,signal);
      if(incoming.revision===outbound?.revision){
        await writeCloudState(id,sha,incoming.revision);
        continue;
      }
      if(!removed || (!incoming.deleted && incoming.revision!==state.deletedLocalRevision)){
        const bothChanged=!!snapshot && snapshot.revision!==state?.revision;
        if(!await adoptRemote(id,sha,incoming,snapshot||undefined,state,bothChanged)) pending=true;
        continue;
      }
      if(incoming.deleted){
        await writeCloudState(id,sha,outbound.revision);
        continue;
      }
    }
    if(outbound){
      const titleAndBody=(outbound.title||'')+'\n'+(outbound.body||'')+'\n'+(outbound.curatorNote||'')+'\n'+(outbound.original?.source||'');
      if(titleAndBody.includes(sessionToken)||/\b(?:github_pat_|gh[pousr]_)[A-Za-z0-9_]{20,}/.test(titleAndBody)){
        pending=true;
        continue;
      }
      try {
        const saved=await uploadDraft(sessionToken,id,outbound,sha,signal);
        await writeCloudState(id,saved,outbound.revision);
      }catch(error){
        if(error.status===409 || error.status===422){pending=true;continue;}
        throw error;
      }
    }
  }
  return !pending;
}

function syncCloud(restoreOnFirstLogin=false){
  if(cloudJob||!token||!draftDatabase) return cloudJob;
  const sessionToken=token;
  const abort=new AbortController();
  cloudController=abort;
  const timeout=setTimeout(()=>abort.abort(),90000);
  $('cloudSync').disabled=true;
  $('cloudStatus').textContent='正在同步私有草稿…';
  cloudJob=(async()=>{
    try {
      await draftQueue;
      const completed=await reconcileDrafts(sessionToken,abort.signal);
      if(token!==sessionToken) return;
      if(restoreOnFirstLogin && !activeDraftId && !editing && !dirty && !busy) await restoreDraft();
      if($('draftList').open && !busy) await renderDraftList();
      $('cloudStatus').textContent=cloudConflict?
        '两台设备修改了同一篇，已在草稿列表保留两份。':
        completed?'私有草稿已同步':'有草稿尚未同步，请保持页面打开或点击立即同步。';
      if(cloudConflict && completed) cloudConflict=false;
    }catch(error){
      if(token===sessionToken) $('cloudStatus').textContent=abort.signal.aborted?
        '同步已暂停，本机草稿仍会保存。':error.message;
    }finally{
      clearTimeout(timeout);
      cloudController=null;
      cloudJob=null;
      $('cloudSync').disabled=false;
    }
  })();
  return cloudJob;
}

$('cloudSync').onclick=()=>syncCloud();
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='visible' && token && !$('desk').hidden) scheduleCloud(500);
});
setInterval(()=>{if(document.visibilityState==='visible' && token && !$('desk').hidden) syncCloud();},45000);

const legacyVault='museum.token.v1';
let legacyLogin, rememberedLogin;
try { legacyLogin=localStorage.getItem(legacyVault); } catch {}
function loginMode(){
  const migrate=!!legacyLogin && !rememberedLogin;
  $('keyRow').hidden=$('key').disabled=migrate || !!rememberedLogin;
  $('rememberRow').hidden=migrate || !!rememberedLogin;
  $('remember').disabled=!draftDatabase;
  $('passRow').hidden=$('pass').disabled=!migrate;
  $('pass').required=migrate;
  $('forget').hidden=!legacyLogin&&!rememberedLogin;
  $('login').querySelector('.ink').textContent=migrate?'迁移旧版登录　 ↗':'进入工作台　 ↗';
}

function updateLogin(value){
  return new Promise((resolve,reject)=>{
    const transaction=draftDatabase.transaction('login','readwrite');
    const store=transaction.objectStore('login');
    if(value) store.put(value,'remembered');
    else store.delete('remembered');
    transaction.oncomplete=()=>resolve();
    transaction.onabort=()=>reject(transaction.error || Error('无法更新本机登录记录。'));
  });
}

async function legacyToken(password){
  const {salt,iv,data}=JSON.parse(legacyLogin);
  const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:new Uint8Array(salt),iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['decrypt']);
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(iv)},key,new Uint8Array(data));
  return new TextDecoder().decode(plain);
}

async function rememberLogin(){
  const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(token));
  await updateLogin({key,iv,data});
  rememberedLogin=true;
  try {localStorage.removeItem(legacyVault); legacyLogin=null;} catch {}
}

async function forgetLogin(){
  if(draftDatabase) await updateLogin(null);
  else if(rememberedLogin) throw Error('暂时无法清除本机登录记录，请重试。');
  if(legacyLogin) localStorage.removeItem(legacyVault);
  rememberedLogin=legacyLogin=null;
}

async function authenticate(automatic=false){
  const button=$('login').querySelector('.ink');
  if(button.disabled) return;
  button.disabled=$('forget').disabled=true;
  status(automatic?'正在自动登录…':'正在核对馆主身份…');
  try {
    const password=$('pass').value;
    const supplied=value('key');
    const migrate=!!legacyLogin&&!rememberedLogin;
    $('pass').value=$('key').value='';
    if(rememberedLogin){
      const saved=await readStored(draftDatabase,'login','remembered');
      if(!saved){
        rememberedLogin=false;
        throw Error('本机登录记录已清除，请重新输入令牌。');
      }
      const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:saved.iv},saved.key,saved.data);
      token=new TextDecoder().decode(plain);
    }else if(migrate){
      token=await legacyToken(password).catch(()=>{throw Error('旧版密码解锁失败，可选择重新输入 GitHub 令牌。')});
    }else token=supplied;
    const user=await api('/user');
    if(user.login.toLowerCase()!==owner.toLowerCase()) throw Error('仅限馆主登录。');
    const project=await api(repo);
    if(project.owner.id!==user.id || !project.permissions?.push) throw Error('该账号无权发布到这个仓库。');
    await sync();
    let notice='';
    if(!rememberedLogin && (migrate||$('remember').checked)){
      try {await rememberLogin();}
      catch {notice='本次已登录，浏览器未能记住登录。';}
    }
    await restoreDraft();
    $('gate').hidden=true;
    $('exit').hidden=$('desk').hidden=false;
    status(notice);
    render();
    syncCloud(true);
  }catch(error){
    token='';
    if(rememberedLogin && (error.httpStatus===401 || error.name==='OperationError')){
      try {await forgetLogin();} catch {}
    }
    loginMode();
    status(error.message);
  }finally{button.disabled=$('forget').disabled=false;}
}

$('login').onsubmit=event=>{
  event.preventDefault();
  authenticate();
};
$('forget').onclick=async()=>{
  try {
    await forgetLogin();
    $('login').reset();
    $('remember').checked=true;
    loginMode();
    $('key').focus();
    status('');
  }catch(error){status(error.message);}
};
$('exit').onclick=async()=>{
  if(busy) return;
  $('exit').disabled=true;
  await draftQueue;
  if(dirty && !draftSaved && !confirm('最新草稿未能保存，退出后可能丢失这次修改。确定退出？')){
    $('exit').disabled=false;
    return;
  }
  try {
    await forgetLogin();
    token='';
    cloudController?.abort();
    dirty=false;
    location.reload();
  }catch(error){
    status(error.message);
    $('exit').disabled=false;
  }
};

async function prepareWorkbench(){
  const button=$('login').querySelector('.ink');
  button.disabled=true;
  try {
    draftDatabase=await openDraftDatabase();
    const db=draftDatabase;
    db.onversionchange=()=>{db.close(); draftDatabase=null; draftSaved=false;};
    rememberedLogin=!!await readStored(db,'login','remembered');
  }catch(error){
    status(error.message || '无法打开本机保存功能。');
  }
  loginMode();
  button.disabled=false;
  if(rememberedLogin) await authenticate(true);
}
window.addEventListener('beforeunload', e => {
  if(dirty && !draftSaved) {e.preventDefault(); e.returnValue = true;}
});
window.addEventListener('pagehide', () => {token = '';});
window.addEventListener('pageshow', e => {if(e.persisted) location.reload();});

for (const [id,name] of Object.entries(halls)) {
  $('hall').add(new Option(name,id));
  $('filterHall').add(new Option(name,id));
  $('categoryHall').add(new Option(name,id));
}
$('hall').value = 'amber';
const createOption = '__create__';
let selected = '';
let renameId = null;
const displayName = (hall,id) => catalog.labels?.[hall+'/'+id] || id;
function categoryRows() {
  const hall=value('categoryHall');
  const rows=catalog.categories[hall].map(id=>{
    const row=document.createElement('div'),info=document.createElement('div');
    row.className='record';
    const count=catalog.entries.filter(r=>r.hall===hall && r.category===id).length;
    const number=document.createElement('small');
    number.textContent=count+' 篇馆藏';
    info.append(displayName(hall,id),number);
    const edit=document.createElement('button');
    edit.textContent='重命名';
    edit.onclick=()=>{
      renameId=id;
      $('destination').textContent=halls[hall]+' · '+count+' 篇馆藏';
      $('categoryTitle').textContent='修改分类名称';
      $('saveCategory').textContent='保存修改';
      $('categoryName').value=displayName(hall,id);
      categoryHint();
      $('newCategory').showModal();
      $('categoryName').select();
    };
    row.append(info,edit);
    return row;
  });
  $('categoryRows').replaceChildren(...rows);
  $('categoryStatus').textContent=rows.length?'':'暂时没有分类，可在写稿时选择「＋ 新建分类」。';
}
$('manageCategories').onclick=()=>{
  if(busy) return;
  $('categoryHall').value=value('hall');
  categoryRows();
  $('categoryList').showModal();
};
$('categoryHall').onchange=categoryRows;
$('closeCategories').onclick=()=>$('categoryList').close();
function categories(preferred) {
  const hall = value('hall');
  const names = [...catalog.categories[hall]];
  if (!names.length) names.push('');
  $('category').replaceChildren(...names.map(c => new Option(displayName(hall,c) || '未分类', c)),new Option('＋ 新建分类',createOption));
  if(names.includes(preferred)) $('category').value = preferred;
  selected = value('category');
}
const categoryHint = () => $('feedback').textContent = renameId
  ? '分类下的文章将统一显示新名称，编号和链接保持不变。'
  : '保存后将在展馆目录公开显示，当前稿件不会发布。';
$('categoryName').oninput = categoryHint;
$('category').onchange = () => {
  if(value('category') !== createOption) { selected=value('category'); render(); return; }
  $('category').value = selected;
  render();
  renameId=null;
  $('categoryTitle').textContent='新建分类';
  $('saveCategory').textContent='保存并选用';
  $('destination').textContent = halls[value('hall')];
  $('categoryName').value = '';
  categoryHint();
  $('newCategory').showModal();
};
$('cancel').onclick = () => $('newCategory').close();
$('newCategory').oncancel = e => {if(busy) e.preventDefault();};
async function currentHead() {
  const head = await api(repo+'/commits/main');
  if(head.sha !== catalog.sha) {
    throw Error('仓库有新提交，已停止写入。请先复制未保存的文字，等部署完成后刷新再编辑。');
  }
  return head;
}
const latestHead = () => api(repo+'/commits/main');
const compare = (base,head) => api(repo+'/compare/'+base+'...'+head);
class RepositoryMoved extends Error {}

async function publicationHead(hall, category) {
  let compared;
  for(let attempt=0;attempt<20;attempt++){
    const head=await latestHead();
    if(head.sha===catalog.sha) return head;
    status('仓库有新提交，正在同步馆藏目录。正文和配图已保留…');
    const latest=await deployedCatalog().catch(()=>null);
    if(latest?.sha===head.sha){
      // Keep the current selection if its category still exists.
      const stillAssigned=editing && editing.hall===hall && editing.category===category &&
        latest.entries.some(record=>record.path===editing.path&&record.category===category);
      useCatalog(latest,category);
      if(category && value('category')!==category){
        if(!stillAssigned){
          const placeholder=new Option('请选择分类',createOption,true,true);
          placeholder.disabled=true;
          $('category').prepend(placeholder);
          render();
          throw Error('所选分类已变更，请重新选择分类后提交。');
        }
        $('category').add(new Option(displayName(hall,category),category));
        selected=$('category').value=category;
      }
      if(editing){
        const updated=latest.entries.find(record=>record.path===editing.path);
        if(updated) editing.number=updated.number;
      }
      render();
      return head;
    }
    if(compared!==head.sha){
      compared=head.sha;
      const changes=await compare(catalog.sha,head.sha).catch(()=>null);
      // GitHub returns at most 300 changed files. Only skip Pages for a complete,
      // forward comparison where every changed path is independent of the catalog.
      const publicPresentation=/^(?:src\/(?:pages|components|css|theme)\/|static\/(?:img|fonts)\/)/;
      const harmless=path=>publicPresentation.test(path);
      if(changes?.status==='ahead' && changes.files?.length>0 && changes.files.length<300 &&
        changes.files.every(file=>harmless(file.filename)&&(!file.previous_filename||harmless(file.previous_filename)))){
        catalog.sha=head.sha;
        return head;
      }
    }
    status('正在等待新版馆藏目录上线，完成后会自动提交。正文和配图已保留…');
    if(attempt<19) await new Promise(resolve=>setTimeout(resolve,10000));
  }
  throw Error('新版目录还未上线。等部署完成后在此页直接重试即可。');
}

async function originalSource(path,ref){
  const file=await api(repo+'/contents/'+path+'?ref='+ref);
  if(file.encoding!=='base64'||!file.content) throw Error('未能读取原稿。');
  return new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(file.content),c=>c.charCodeAt(0))).replace(/\r\n/g,'\n');
}

async function verifyEditingSource(head){
  if(!editing || editing.baseSha===head.sha) return;
  const latest=await originalSource(editing.path,head.sha).catch(error=>{
    if(error.httpStatus===404) throw Error('这篇文章已在别处删除，已保留你的编辑稿。');
    throw error;
  });
  if(latest!==editing.source) throw Error('同一篇文章已在别处修改。请另开一页核对新版，再合并修改。');
  editing.baseSha=head.sha;
}

async function commitFiles(head,tree,message,retryOnAdvance=false) {
  const base=await api(repo+'/git/trees',{base_tree:head.commit.tree.sha,tree});
  const commit=await api(repo+'/git/commits',{message,tree:base.sha,parents:[head.sha]});
  try {
    await api(repo+'/git/refs/heads/main',{sha:commit.sha,force:false},'PATCH');
  } catch(error) {
    if(!retryOnAdvance) throw error;
    const remote=await latestHead();
    if(remote.sha===commit.sha) return commit.sha;
    if(remote.sha===head.sha) throw error;
    const ancestry=await compare(commit.sha,remote.sha);
    if(ancestry.status==='ahead' || ancestry.status==='identical') return commit.sha;
    throw new RepositoryMoved('提交时仓库又有新提交。');
  }
  return commit.sha;
}
$('categoryForm').onsubmit = async event => {
  event.preventDefault();
  if(busy) return;
  const feedback = text => $('feedback').textContent = text;
  const hall=value(renameId?'categoryHall':'hall'), name=value('categoryName').normalize('NFC');
  if(!/^[\p{L}\p{N}][\p{L}\p{N}\p{M} ·&＋+（）()_-]*$/u.test(name) || name==='未分类' || name.includes(token))
    return feedback('请以文字或数字开头，避免特殊符号和保留名称“未分类”。');
  const key = s => s.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
  if(renameId && displayName(hall,renameId)===name) return feedback('请输入新的分类名称。');
  if(catalog.categories[hall].some(c=>c!==renameId && key(displayName(hall,c))===key(name))) return feedback('本馆已有这个分类，请直接选用。');
  $('saveCategory').disabled=$('cancel').disabled=$('categoryName').disabled=busy=true;
  try {
    feedback('正在保存到展馆目录…');
    const head=await currentHead();
    const labels={...catalog.labels};
    const id=renameId || (catalog.categories[hall].includes(name)?'cat-'+crypto.randomUUID():name);
    const old=displayName(hall,id);
    const files=[];
    const jsonFile=(path,data)=>({path,type:'blob',mode:'100644',content:JSON.stringify(data,null,2)+'\n'});
    const updated={...catalog.categories};
    if(!renameId) {
      updated[hall]=[...updated[hall],id];
      files.push(jsonFile('src/data/categories.json',updated));
    }
    if(renameId || id!==name) {
      if(id===name) delete labels[hall+'/'+id];
      else labels[hall+'/'+id]=name;
      files.push(jsonFile('src/data/categoryLabels.json',labels));
    }
    const sha=await commitFiles(head,files,halls[hall]+(renameId?'将「'+old+'」改为':'新增分类')+'「'+name+'」');
    catalog={...catalog,sha,categories:updated,labels};
    categories(renameId?selected:id);
    if(dirty) saveDraft();
    render(); $('newCategory').close();
    if(renameId) {
      categoryRows();
      $('categoryStatus').textContent='已将「'+old+'」改为「'+name+'」，部署后生效。';
      return;
    }
    status('已保存并选用「'+name+'」。可继续写稿，部署后前台同步显示。');
  } catch(e) {feedback(e.message);}
  finally { $('saveCategory').disabled=$('cancel').disabled=$('categoryName').disabled=busy=false; }
};
const now = new Date();
$('date').value = new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
$('hall').onchange = () => {categories(); saveDraft(); render();};
$('editor').oninput = e => {if(e.target === $('hall') || (e.target === $('category') && value('category')===createOption)) return; saveDraft(); render();};
$('narrow').onclick = () => {
  const narrow = document.querySelector('article').classList.toggle('narrow');
  $('narrow').textContent = narrow ? '恢复宽度' : '手机宽度';
};
function entry() {
  const hall=value('hall'), category=value('category'), date=value('date');
  const same=editing && editing.hall===hall && editing.category===category;
  const peers=catalog.entries.filter(r=>r.hall===hall && r.category===category && r.path!==editing?.path);
  const number=String(1+peers.filter(r=>r.date<date || (r.date===date && (!same || +r.number<+editing.number))).length).padStart(3,'0');
  const label=[halls[hall],category,number].filter(Boolean).join(' · ');
  const day=date.split('-').map(Number);
  const written=date ? day[0]+'年'+day[1]+'月'+day[2]+'日' : '';
  const {main,notes}=readNoteDefinitions(value('body'));
  const blocks=main.split(/(\[图片\d+\])|\n[ \t]*\n+/).filter(Boolean).map(s=>s.trim()).filter(Boolean);
  const displayLabel=[halls[hall],displayName(hall,category),number].filter(Boolean).join(' · ');
  return {title:value('title'),hall,category,date,number,label,displayLabel,written,blocks,notes};
}
// Only allow the formatting we preview. Keep JSX, imports and expressions inert.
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
function render() {
  if (!catalog) return;
  const {title,displayLabel,written,blocks,notes}=entry();
  $('heading').textContent=title || '未命名作品';
  $('meta').textContent=displayLabel+(editing?.special ? '　'+editing.date : written?'　写于 '+written:'');
  let count=0, images=0;
  $('paper').replaceChildren(...blocks.map(text=>{
    if(text==='[分隔线]') return document.createElement('hr');
    if (photos.has(text)) {
      const img=new Image(); img.src=photos.get(text).url; img.alt=text; images++; return img;
    }
    count+=text.replace(/\[\^note-\d+\]/g,'').replace(/\s/g,'').length;
    return formatBlock(text,true,notes);
  }));
  $('count').textContent=count+' 字符 · '+images+' 张图';
}
$('pick').onclick = () => $('files').click();
const bodyArea=$('body');
let noteCaret;
function localToday(){
  const now=new Date();
  return new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
}
$('openNote').onclick=()=>{
  if(busy || bodyArea.matches(':disabled')) return;
  noteCaret=bodyArea.selectionEnd;
  const panel=$('curatorNoteEditor');
  panel.hidden=false;
  panel.open=true;
  if(!$('curatorNoteDate').value) $('curatorNoteDate').value=localToday();
  $('curatorNote').focus();
};
$('insertNote').onclick=()=>{
  if(busy || bodyArea.matches(':disabled')) return;
  const note=value('curatorNote').replace(/\s*\n\s*/g,' ');
  const date=value('curatorNoteDate');
  if(!note || !validNoteDate(date)) return status('请填写补记内容和具体日期。');
  const raw=bodyArea.value;
  const at=noteCaret??bodyArea.selectionEnd;
  const left=raw.slice(0,at).trimEnd();
  const {main,notes}=readNoteDefinitions(raw);
  if(!left || left.length>main.length || !left.slice(left.lastIndexOf('\n')+1).trim() ||
    /\[图片\d+\]$/.test(left) || /\[\^note-\d*$/.test(left) || /^\s*\[\^note-\d+\]:/.test(left.slice(left.lastIndexOf('\n')+1))){
    return status('请把光标放在正文句末，再插入补记。');
  }
  let number=1;
  while(notes.has('note-'+number) || raw.includes('[^note-'+number+']')) number++;
  const id='note-'+number;
  const reference='[^'+id+']';
  bodyArea.value=(raw.slice(0,left.length)+reference+raw.slice(left.length)).trimEnd()+'\n\n[^'+id+']: '+date+' '+note;
  bodyArea.setSelectionRange(left.length+reference.length,left.length+reference.length);
  noteCaret=undefined;
  $('curatorNote').value='';
  $('curatorNoteEditor').open=false;
  saveDraft();
  render();
  status('已把补记插入所选句末。');
  bodyArea.focus();
};
$('files').onchange=()=>insertMedia([...$('files').files],false);
bodyArea.addEventListener('dragover',event=>{
  if(event.dataTransfer.types.includes('Files')) event.preventDefault();
});
bodyArea.addEventListener('drop',event=>{
  if(!event.dataTransfer.files.length) return;
  event.preventDefault();
  insertMedia([...event.dataTransfer.files],false);
});

// Read clipboard data only during a paste. Never mount clipboard HTML or load external URLs.
bodyArea.addEventListener('paste',event=>{
  const data=event.clipboardData;
  if(!data || busy || bodyArea.matches(':disabled')) return;
  const files=[...data.files];
  if(!files.length) for(const item of data.items){
    if(item.kind==='file' && item.type.startsWith('image/')){
      const file=item.getAsFile();
      if(file) files.push(file);
    }
  }
  const html=data.getData('text/html');
  if(!/<img\b/i.test(html)) {
    if(!files.length) return;
    event.preventDefault();
    insertMedia(files,true);
    return;
  }
  event.preventDefault();
  const template=document.createElement('template');
  template.innerHTML=html;
  const nodes=template.content;
  const images=[...nodes.querySelectorAll('img')];
  const parts=[];
  let index=0,missing=0;
  function walk(node){
    if(node.nodeType===Node.TEXT_NODE) {parts.push(node.data);return;}
    if(/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|IFRAME|OBJECT|SVG)$/.test(node.nodeName)) return;
    if(node.nodeName==='IMG'){
      const src=node.getAttribute('src')||'';
      if(files.length===images.length) parts.push(files[index++]);
      else if(/^data:image\/(?:png|jpeg|webp);base64,/i.test(src)) parts.push({src});
      else if(index<files.length) parts.push(files[index++]);
      else {parts.push('[图片未复制]');missing++;}
      return;
    }
    if(node.nodeName==='BR') parts.push('\n');
    const block=/^(P|DIV|LI|H[1-6]|BLOCKQUOTE|TR)$/.test(node.nodeName);
    if(block) parts.push('\n');
    node.childNodes.forEach(walk);
    if(block) parts.push('\n');
  }
  walk(nodes);
  if(!images.length && !files.length) return insertMedia([data.getData('text/plain')],true);
  if(files.length>images.length && !index) return insertMedia(files,true);
  parts.push(...files.slice(index));
  insertMedia(parts,true,missing);
});
function embeddedImage(src){
  if(src.length>32000100) throw Error('单张图片不能超过 24 MB。');
  const bytes=atob(src.slice(src.indexOf(',')+1));
  return new Blob([Uint8Array.from(bytes,c=>c.charCodeAt(0))],{type:src.slice(5,src.indexOf(';')).toLowerCase()});
}
async function insertMedia(parts,replace,missing=0){
  if(busy || !parts.length || bodyArea.matches(':disabled')) return;
  const start=replace?bodyArea.selectionStart:bodyArea.selectionEnd;
  const end=bodyArea.selectionEnd;
  const pending=new Map();
  let imageNumber=0;
  for(const marker of photos.keys()) imageNumber=Math.max(imageNumber,Number(marker.slice(3,-1)));
  $('fields').disabled=$('exit').disabled=busy=true;
  status('正在处理图片…');
  try {
    const output=[];
    for(const part of parts){
      if(typeof part==='string'){output.push(part);continue;}
      const file=part.src?embeddedImage(part.src):part;
      if(!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>24000000) throw Error('请选择 24 MB 以内的 JPG、PNG 或 WebP。');
      const bitmap=await createImageBitmap(file);
      const canvas=document.createElement('canvas');
      const scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
      bitmap.close();
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.91));
      if(!blob) throw Error('无法转换图片，请更换图片重试。');
      const marker='[图片'+(++imageNumber)+']';
      pending.set(marker,{blob,url:URL.createObjectURL(blob)});
      output.push('\n\n'+marker+'\n\n');
    }
    const text=output.join('').replace(/\n{3,}/g,'\n\n');
    if(!text) return;
    bodyArea.setRangeText(text,start,end,'end');
    for(const [marker,photo] of pending) photos.set(marker,photo);
    saveDraft();
    status(missing?missing+' 张图片只有链接，未能复制。请复制图片本身或批量拖入图片。':
      '已插入 '+pending.size+' 张图片，移动正文中的标记可调整位置。');
  } catch(e) {
    for(const photo of pending.values()) URL.revokeObjectURL(photo.url);
    status('未插入本批图片。'+e.message);
  } finally {
    $('files').value='';
    $('fields').disabled=$('exit').disabled=busy=false;
    bodyArea.focus({preventScroll:true});
    render();
  }
}

// Treat the editor as plain text, including MDX syntax and import statements.
function escapeText(s) {
  return s.replace(/^[a-zA-Z]|[!-/:-@\x5b-\x60{-~]/g, c=>'&#'+c.charCodeAt(0)+';');
}
function markdown(item,slug,paths) {
  const {title,hall,category,number,date,label,written,blocks,notes}=item;
  const data={title,slug:'/'+slug,museum_hall:hall,category,specimen:number,date,hide_table_of_contents:true};
  const lines=Object.entries(data).map(([k,v])=>k+': '+JSON.stringify(v));
  const body=blocks.map(s=>s==='[分隔线]' ? '<hr />' : paths.has(s) ? '!['+escapeText(title)+']('+paths.get(s)+')' :
    formatBlock(s,false,notes)).join('\n\n');
  const text=category==='诗歌' ? '<div className="poem">\n\n'+body+'\n\n</div>' : body;
  return ['---',...lines,'---','','<p className="writing-date">'+escapeText(label)+'　写于 <time dateTime="'+date+'">'+written+'</time></p>',
    '',text,'','[← 返回'+escapeText(category || halls[hall])+'目录](/'+hall+'/'+(category?'?category='+encodeURIComponent(category).replaceAll('(','%28').replaceAll(')','%29'):'')+')',noteDefinitions(notes),''].join('\n');
}
function base64(blob) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onerror=()=>reject(Error('图片读取失败。'));
    reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.readAsDataURL(blob);
  });
}
$('editor').onsubmit = async event => {
  event.preventDefault();
  if(busy) return;
  let item=entry();
  if(item.category===createOption) return status('请先选择分类。');
  if(!item.title || (!editing?.special && !item.blocks.length)) return status('请填写标题和正文。');
  if([item.title,value('body'),value('curatorNote')].join('\n').includes(token)) return status('稿件中包含当前登录令牌，请移除后再发布。');
  if(!editing?.special && value('curatorNote')) return status('补记还未插入正文，请先插入脚注或清空补记编辑框。');
  if(!editing?.special && !validDraftNotes(value('body'),item.notes)) return status('请核对脚注标记、对应定义和补记日期。');
  if(value('body').includes('[图片未复制]')) return status('还有未复制的图片，请补上图片或删除提示后发布。');
  if(item.blocks.some(b=>/^\[图片\d+\]$/.test(b) && !photos.has(b))) return status('存在失效的图片标记，请重新插入。');
  if(!confirm(editing ? '将修改保存到《'+editing.title+'》并更新网站？原网址不变。' : '将《'+item.title+'》公开发布到'+item.displayLabel+'？文章与配图将进入公开仓库。')) return;
  $('fields').disabled=$('exit').disabled=busy=true;
  try {
    status('正在核对馆藏编号…');
    let head=await publicationHead(item.hall,item.category);
    await verifyEditingSource(head);
    item=entry();
    const slug=editing?.slug || item.hall+'-'+crypto.randomUUID();
    const tree=[], paths=new Map();
    for(const marker of new Set(item.blocks.filter(s=>photos.has(s)))) {
      if(photos.get(marker).path) {paths.set(marker,photos.get(marker).path);continue;}
      status('正在上传 '+marker+'…');
      const photo=photos.get(marker);
      if(!photo.upload){
        const path='/img/entries/'+crypto.randomUUID()+(photo.blob.type==='image/webp'?'.webp':'.png');
        const {sha}=await api(repo+'/git/blobs',{encoding:'base64',content:await base64(photo.blob)});
        photo.upload={path,sha};
      }
      paths.set(marker,photo.upload.path);
      tree.push({path:'static'+photo.upload.path,mode:'100644',type:'blob',sha:photo.upload.sha});
    }
    if(dirty && tree.length) saveDraft();
    status('正在提交馆藏…');
    const path=editing?.path || 'content/'+item.hall+'/'+slug+'.md';
    let content;
    for(let attempt=0;attempt<3;attempt++){
      if(attempt){
        head=await publicationHead(item.hall,item.category);
        await verifyEditingSource(head);
        item=entry();
      }
      content=serialize(item,slug,paths);
      try {
        catalog.sha=await commitFiles(head,[...tree,{path,type:'blob',mode:'100644',content}],
          (editing?'更新':'收录')+'《'+item.title+'》',true);
        break;
      } catch(error) {
        if(!(error instanceof RepositoryMoved) || attempt===2) throw error;
      }
    }
    for(const [marker,path] of paths) {
      const photo=photos.get(marker);
      if(photo.blob) recentImages.set(path,photo.blob);
    }
    const record=editing?.special ? {...editing.record,title:item.title} : {
      path,slug,title:item.title,category:item.category,hall:item.hall,number:item.number,date:item.date
    };
    catalog.entries=[record,...catalog.entries.filter(r=>r.path!==path)];
    recount();
    dirty=false;
    if(draftRevision || draftPending) await queueDraft(null);
    status('已提交，等待网站构建。');
    for(const [text,url] of [['查看部署','https://github.com/'+repo.slice(7)+'/actions'],['文章地址','/collection/'+slug+'/']]) {
      const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener';a.textContent=text;
      $('status').append('　',a);
    }
    const again=document.createElement('button'); again.textContent='再写一篇';
    again.onclick=()=>newEntry();
    const resume=document.createElement('button'); resume.textContent='继续编辑';
    resume.onclick=()=>loadEntry(record,content);
    $('status').append('　',resume,'　',again);
  } catch(e) {status(e.message+' 正文和配图仍在本页，无需刷新或重新上传。');$('fields').disabled=false;}
  finally {busy=$('exit').disabled=false;window.scrollTo(0,0);}
};

// The catalog is a snapshot of the deployed commit. Advance it only after a
// successful fast-forward, so the next edit need not wait for Pages.
function recount() {
  catalog.numbers={};
  for(const r of [...catalog.entries].sort((a,b)=>a.date.localeCompare(b.date)||+a.number- +b.number||a.slug.localeCompare(b.slug))) {
    const key=r.hall+'/'+r.category;
    catalog.numbers[key]=(catalog.numbers[key]||0)+1;
    r.number=String(catalog.numbers[key]).padStart(3,'0');
  }
}
function linkTo(r) {return '/collection/'+encodeURIComponent(r.slug)+'/';}
function clearEditor() {
  activeDraftId=draftRevision=null;
  draftSaved=false;
  draftChange++;
  draftMessage('草稿自动保存在此浏览器');
  for(const photo of photos.values()) if(photo.url.startsWith('blob:')) URL.revokeObjectURL(photo.url);
  photos.clear();
  editing=null;
  dirty=false;
  $('title').value=$('body').value='';
  $('curatorNote').value=$('curatorNoteDate').value='';
  $('curatorNoteEditor').hidden=true;
  $('curatorNoteEditor').open=false;
  $('openNote').hidden=false;
  noteCaret=undefined;
  $('fields').disabled=false;
  for(const id of ['date','hall','category','body','pick']) $(id).disabled=false;
  $('original').hidden=$('notice').hidden=true;
  $('mode').textContent='NEW ENTRY　 /　 新增馆藏';
  $('publish').textContent='确认发布　 ↗';
  status('');
}
function blankEditor(){
  clearEditor();
  const today=new Date();
  $('date').value=new Date(today.getTime()-today.getTimezoneOffset()*60000).toISOString().slice(0,10);
  categories(selected);
  rememberDraft(null);
  render();
}
async function newEntry(){
  if(busy) return;
  busy=true;
  const wasDisabled=$('fields').disabled;
  $('fields').disabled=true;
  try {
    if(await preserveDraft()){
      blankEditor();
      $('title').focus();
    }else $('fields').disabled=wasDisabled;
  }finally{busy=false;}
}
$('newEntry').onclick=newEntry;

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

function serializeNotesOnly(item,source){
  if(!editing.sourceBody || editing.date!==item.date || editing.hall!==item.hall || editing.category!==item.category) return;
  const {main,notes}=readNoteDefinitions(value('body'));
  const desired=withoutReferences(main,notes);
  const previous=editing.sourceBody;
  if(!notes.size&&!previous.notes.size) return;
  const raw=withoutReferences(previous.raw,previous.notes).plain;
  const mapping=sourceOffsets(raw);
  if(mapping.plain!==desired.plain) return;
  let body=raw;
  for(const ref of [...desired.references].reverse()){
    const offset=mapping.offsets[ref.offset];
    body=body.slice(0,offset)+ref.marker+body.slice(offset);
  }
  const [before]=source.split('\n---\n',1);
  const previousHeader=editing.source.slice(0,editing.source.indexOf('\n---\n',4));
  const delta=before.length-previousHeader.length;
  const withoutTail=source.replace(noteTail,'\n');
  return (withoutTail.slice(0,previous.start+delta)+body+withoutTail.slice(previous.end+delta)).trimEnd()+noteDefinitions(notes)+'\n';
}

function serialize(item,slug,paths) {
  if(!editing) return markdown(item,slug,paths);
  const {source,initial,special}=editing;
  const retitled=item.title===editing.title?source:source.replace(/^title:.*$/m,()=> 'title: '+JSON.stringify(item.title));
  if(special) return retitled;
  const bodyUnchanged=initial===value('body') && editing.date===item.date &&
    editing.hall===item.hall && editing.category===item.category;
  if(bodyUnchanged) return retitled;
  const notesOnly=serializeNotesOnly(item,retitled);
  if(notesOnly!==undefined) return notesOnly;
  const next=markdown(item,slug,paths);
  const end='\n---\n';
  const front=retitled.slice(0,retitled.indexOf(end,4)).replace(/^(museum_hall|category|specimen|date):.*$/gm,(_,k)=>
    k+': '+JSON.stringify(({museum_hall:item.hall,category:item.category,specimen:item.number,date:item.date})[k]));
  return front+next.slice(next.indexOf(end,4));
}

function readEntry(record,source) {
  const tail=source.match(noteTail)?.[0]||'';
  const originalBody=tail?source.slice(0,-tail.length):source;
  const parts=originalBody.match(/^---\n[\s\S]*?\n---\n\s*<p className="writing-date">[^\n]*<\/p>\s*([\s\S]*?)\s*\[← 返回[^\n]+\]\([^\n]+\)\s*$/d);
  const assets=new Map();
  let body=parts?.[1]||'';
  let bodyStart=parts?.indices[1][0];
  const poem=body.match(/^<div className="poem">\s*/);
  if(poem){
    bodyStart+=poem[0].length;
    body=body.slice(poem[0].length).replace(/\s*<\/div>$/,'');
  }
  const sourceBody=parts?{raw:body,start:bodyStart,end:bodyStart+body.length,notes:readNoteDefinitions(tail).notes}:null;
  body=body.replace(entryImage,(_,path)=>{
    const marker='[图片'+(assets.size+1)+']';
    const local=recentImages.get(path);
    assets.set(marker,{path,blob:local,url:local?URL.createObjectURL(local):path});
    return marker;
  }).replace(/^<hr\s*\/>$/gm,'[分隔线]');
  const special=!parts || record.path.endsWith('.mdx') || !/^\d{4}-\d\d-\d\d$/.test(record.date) ||
    /<\/?[a-zA-Z]|^\x60\x60\x60/m.test(body);
  const initial=special?'':decodeEntities(body.replace(/ +\n/g,'\n')+tail).trim();
  return {...record,record,source,sourceBody,initial,assets,special,...noteFromSource(source)};
}
function validPath(r) {
  if(!/^content\/(wild|amber|fragments|strata)\/[\w-]+\.mdx?$/.test(r.path)) throw Error('无法确认文章路径，已停止操作。');
}
async function loadEntry(r,justSaved) {
  if(busy) return;
  busy=true;
  $('libraryStatus').textContent='正在读取原稿…';
  try {
    if(!await preserveDraft()){
      $('library').close();
      return;
    }
    validPath(r);
    const baseSha=catalog.sha;
    const source=justSaved || await originalSource(r.path,baseSha);
    if(!source.startsWith('---\n') || !/^title:/m.test(source)) throw Error('文章格式异常，未载入。');
    const draft=readEntry(r,source);
    clearEditor();
    showEditing(r,draft,baseSha);
    render();
    $('library').close();
    $('title').focus();
  } catch(e) {
    if($('library').open) $('libraryStatus').textContent=e.message;
    else status(e.message);
  }
  finally {busy=false;}
}
function showEditing(r,draft,baseSha){
  editing={...draft,baseSha};
  $('hall').value=r.hall;
  categories(r.category);
  $('title').value=r.title;
  $('body').value=draft.initial;
  $('openNote').hidden=draft.special;
  $('curatorNoteEditor').hidden=true;
  $('curatorNoteEditor').open=false;
  $('curatorNote').value=draft.note||'';
  $('curatorNoteDate').value=draft.noteDate||localToday();
  $('date').value=draft.special?'':r.date;
  for(const [id,photo] of draft.assets) photos.set(id,photo);
  $('mode').textContent='EDIT　 /　 编辑馆藏 · '+r.number;
  $('publish').textContent='保存修改　 ↗';
  $('original').href=linkTo(r);
  $('original').hidden=$('notice').hidden=false;
  $('notice').textContent='保留原网址。更换展馆或分类后，按新分类重新编号。';
  if(draft.special) {
    for(const id of ['date','hall','category','body','pick']) $(id).disabled=true;
    $('notice').textContent='这篇使用专用排版。要在句末加脚注，请编辑 Markdown 原稿。';
    const a=document.createElement('a');
    a.href='https://github.com/'+repo.slice(7)+'/edit/main/'+r.path;
    a.textContent='在 GitHub 编辑原稿 ↗';a.rel='noopener';a.target='_blank';
    $('notice').append(a);
    $('body').value='专用排版 · 请点击「查看原文」查看完整内容。';
  }
}
function filterOptions() {
  const hall=value('filterHall');
  const list=(hall?[hall]:Object.keys(halls)).flatMap(h=>catalog.categories[h].map(c=>displayName(h,c)));
  $('filterCategory').replaceChildren(new Option('全部分类',''),...[...new Set(list)].map(c=>new Option(c,c)));
}
function showRecords() {
  const q=value('search').toLowerCase(),hall=value('filterHall'),cat=value('filterCategory');
  const rows=catalog.entries.filter(r=>(!hall||hall===r.hall)&&(!cat||cat===displayName(r.hall,r.category))&&
    (r.title.toLowerCase().includes(q)||r.number.includes(q))).sort((a,b)=>b.date.localeCompare(a.date)||+a.number- +b.number);
  $('libraryStatus').textContent=rows.length?'共 '+rows.length+' 篇 · 按写作日期排列':'没有匹配的馆藏';
  $('records').replaceChildren(...rows.map(r=>{
    const row=document.createElement('div'),info=document.createElement('div');
    row.className='record';
    const meta=document.createElement('small'),a=document.createElement('a');
    meta.textContent=[halls[r.hall],displayName(r.hall,r.category),r.number,r.date].filter(Boolean).join(' · ');
    a.href=linkTo(r);a.target='_blank';a.rel='noopener';a.textContent=r.title;
    info.append(a,meta);row.append(info);
    for(const [name,action] of [['编辑',loadEntry],['删除',askRemove]]) {
      const button=document.createElement('button');
      button.textContent=name;button.setAttribute('aria-label',name+'《'+r.title+'》');
      if(name==='删除')button.className='danger';
      button.onclick=()=>action(r);
      row.append(button);
    }
    return row;
  }));
  $('records').scrollTop=0;
}
$('manage').onclick=()=>{
  if(busy) return;
  $('filterHall').value=$('search').value='';
  filterOptions();showRecords();$('library').showModal();
};
$('closeLibrary').onclick=()=>{if(!busy)$('library').close();};
$('library').oncancel=$('removal').oncancel=e=>{if(busy)e.preventDefault();};
$('filterHall').onchange=()=>{filterOptions();showRecords();};
$('filterCategory').onchange=$('search').oninput=showRecords;

let removing=null;
function askRemove(r) {
  if(busy) return;
  removing=r;
  $('removeInfo').textContent=[halls[r.hall],displayName(r.hall,r.category),r.number,'《'+r.title+'》'].join(' · ');
  $('confirmTitle').value=$('removeStatus').textContent='';
  $('remove').disabled=true;
  $('removal').showModal();
}
$('keep').onclick=()=>$('removal').close();
$('confirmTitle').oninput=()=>{$('remove').disabled=value('confirmTitle')!==removing.title;};
$('removeForm').onsubmit=async event=>{
  event.preventDefault();
  const r=removing;
  if(busy||!r||value('confirmTitle')!==r.title) return;
  const same=editing?.path===r.path;
  if(same && dirty && !confirm('删除这篇已发布馆藏？本机草稿仍会保留。')) return;
  $('keep').disabled=$('remove').disabled=$('confirmTitle').disabled=busy=true;
  try {
    if(same && !await preserveDraft()) throw Error('请先处理未保存的草稿。');
    validPath(r);
    $('removeStatus').textContent='正在提交删除…';
    const head=await currentHead();
    catalog.sha=await commitFiles(head,[{path:r.path,type:'blob',mode:'100644',sha:null}],'删除馆藏《'+r.title+'》');
    catalog.entries=catalog.entries.filter(item=>item.path!==r.path);
    recount();
    if(same || $('fields').disabled) blankEditor();
    render();$('removal').close();showRecords();
    $('libraryStatus').textContent='已提交删除《'+r.title+'》，部署后生效。';
    status($('libraryStatus').textContent);
    removing=null;
  } catch(e) {$('removeStatus').textContent=e.message;}
  finally { $('keep').disabled=$('remove').disabled=$('confirmTitle').disabled=busy=false; }
};

prepareWorkbench();
