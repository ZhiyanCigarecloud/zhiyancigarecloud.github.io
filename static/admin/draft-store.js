const activeDraftSetting='museum.activeDraft';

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

function updateDraft(draftDatabase,id,snapshot,expectedRevision){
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


export { activeDraftSetting, draftSummary, openDraftDatabase, readStored, rememberDraft, updateDraft };
