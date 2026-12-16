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
let token = '', catalog, busy = false, dirty = false;
const photos = new Map();
const status = message => $('status').textContent = message;
const value = id => $(id).value.trim();

async function api(path, data, method = 'POST') {
  const response = await fetch('https://api.github.com' + path, {
    method: data ? method : 'GET', redirect:'error', cache:'no-store', credentials:'omit',
    headers:{Authorization:'Bearer ' + token, Accept:'application/vnd.github+json', 'Content-Type':'application/json'},
    body: data ? JSON.stringify(data) : undefined
  });
  if (!response.ok) throw Error(({
    401:'令牌已过期或无效，请重新登录。',403:'请检查令牌的仓库范围、Contents 写入权限及请求限额。',
    409:'网站已有更新，请重新核对编号。',422:'提交未通过，请检查主分支是否已更新。'
  })[response.status] || 'GitHub 请求失败（' + response.status + '），请稍后重试。');
  return response.json();
}
async function sync() {
  const res = await fetch('catalog.json', {cache:'no-store'});
  if (!res.ok) throw Error('无法读取馆藏目录。');
  const latest = await res.json();
  if (!latest.sha || !latest.categories) throw Error('请等待工作台部署完成后刷新。');
  catalog = latest;
  categories(value('category') || '诗歌');
}
$('login').onsubmit = async event => {
  event.preventDefault();
  const button = $('login').querySelector('button');
  button.disabled = true;
  token = value('key');
  $('key').value = '';
  status('正在核对馆主身份…');
  try {
    const user = await api('/user');
    if (user.login.toLowerCase() !== owner.toLowerCase()) throw Error('仅限馆主登录。');
    const project = await api(repo);
    if (project.owner.id !== user.id || !project.permissions?.push) throw Error('该账号无权发布到这个仓库。');
    await sync();
    $('gate').hidden = true;
    $('exit').hidden = $('desk').hidden = false;
    status('');
    render();
  } catch(e) { token = ''; status(e.message); }
  finally {button.disabled = false;}
};
$('exit').onclick = () => {
  if (dirty && !confirm('退出会清空未发布的稿件，确定退出？')) return;
  token = ''; dirty = false; $('editor').reset(); location.reload();
};
window.addEventListener('beforeunload', e => {
  if (dirty) {e.preventDefault(); e.returnValue = true;}
});
window.addEventListener('pagehide', () => {token = '';});
window.addEventListener('pageshow', e => {if(e.persisted) location.reload();});

for (const [id,name] of Object.entries(halls)) $('hall').add(new Option(name,id));
$('hall').value = 'amber';
const createOption = '__create__';
let selected = '';
function categories(preferred) {
  const hall = value('hall');
  const names = [...catalog.categories[hall]];
  if (!names.length) names.push('');
  $('category').replaceChildren(...names.map(c => new Option(c || '未分类', c)),new Option('＋ 新建分类',createOption));
  if(names.includes(preferred)) $('category').value = preferred;
  selected = value('category');
}
const categoryHint = () => $('feedback').textContent = '保存后将在展馆目录公开显示，当前稿件不会发布。';
$('categoryName').oninput = categoryHint;
$('category').onchange = () => {
  if(value('category') !== createOption) { selected=value('category'); render(); return; }
  $('category').value = selected;
  render();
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
    await sync(); render();
    throw Error('网站版本有变化。请等上次部署完成，核对分类和编号后重试。');
  }
  return head;
}
async function commitFiles(head,tree,message) {
  const base=await api(repo+'/git/trees',{base_tree:head.commit.tree.sha,tree});
  const commit=await api(repo+'/git/commits',{message,tree:base.sha,parents:[head.sha]});
  await api(repo+'/git/refs/heads/main',{sha:commit.sha,force:false},'PATCH');
  return commit.sha;
}
$('categoryForm').onsubmit = async event => {
  event.preventDefault();
  if(busy) return;
  const feedback = text => $('feedback').textContent = text;
  const hall=value('hall'), name=value('categoryName').normalize('NFC');
  if(!/^[\p{L}\p{N}][\p{L}\p{N}\p{M} ·&＋+（）()_-]*$/u.test(name) || name==='未分类' || name.includes(token))
    return feedback('请以文字或数字开头，避免特殊符号和保留名称“未分类”。');
  const key = s => s.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
  if(catalog.categories[hall].some(c=>key(c)===key(name))) return feedback('本馆已有这个分类，请直接选用。');
  $('saveCategory').disabled=$('cancel').disabled=$('categoryName').disabled=busy=true;
  try {
    feedback('正在保存到展馆目录…');
    const head=await currentHead();
    const updated={...catalog.categories,[hall]:[...catalog.categories[hall],name]};
    const sha=await commitFiles(head,[{
      path:'src/data/categories.json', type:'blob', mode:'100644',content:JSON.stringify(updated,null,2)+'\n'
    }],halls[hall]+'新增分类「'+name+'」');
    catalog={...catalog,sha,categories:updated};
    categories(name); render(); $('newCategory').close();
    status('已保存并选用「'+name+'」。可继续写稿，部署后前台同步显示。');
  } catch(e) {feedback(e.message);}
  finally { $('saveCategory').disabled=$('cancel').disabled=$('categoryName').disabled=busy=false; }
};
const now = new Date();
$('date').value = new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
$('hall').onchange = () => {categories(); render();};
$('editor').oninput = e => {if(e.target === $('category') && value('category')===createOption) return; dirty = true; render();};
$('narrow').onclick = () => {
  const narrow = document.querySelector('article').classList.toggle('narrow');
  $('narrow').textContent = narrow ? '恢复宽度' : '手机宽度';
};
function entry() {
  const hall=value('hall'), category=value('category'), date=value('date');
  const number=String((catalog.numbers[hall+'/'+category] || 0)+1).padStart(3,'0');
  const label=[halls[hall],category,number].filter(Boolean).join(' · ');
  const day=date.split('-').map(Number);
  const written=date ? day[0]+'年'+day[1]+'月'+day[2]+'日' : '';
  const blocks=value('body').split(/(\[图片\d+\])|\n[ \t]*\n+/).filter(Boolean).map(s=>s.trim()).filter(Boolean);
  return {title:value('title'),hall,category,date,number,label,written,blocks};
}
function render() {
  if (!catalog) return;
  const {title,label,written,blocks}=entry();
  $('heading').textContent=title || '未命名作品';
  $('meta').textContent=label+'　写于 '+written;
  let count=0, images=0;
  $('paper').replaceChildren(...blocks.map(text=>{
    if (photos.has(text)) {
      const img=new Image(); img.src=photos.get(text).url; img.alt=text; images++; return img;
    }
    count+=text.replace(/\s/g,'').length;
    const p=document.createElement('p'); p.textContent=text; return p;
  }));
  $('count').textContent=count+' 字符 · '+images+' 张图';
}
$('pick').onclick = () => $('files').click();
$('files').onchange = async () => {
  $('fields').disabled = busy = true;
  status('正在处理图片…');
  try {
    for(const file of $('files').files) {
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
      const marker='[图片'+(photos.size+1)+']';
      photos.set(marker,{blob,url:URL.createObjectURL(blob)});
      const area=$('body');
      area.setRangeText('\n\n'+marker+'\n\n',area.selectionEnd,area.selectionEnd,'end');
      dirty=true;
    }
    status('移动或删除正文中的图片标记，即可调整配图。');
  } catch(e) {status(e.message);}
  finally {$('files').value=''; $('fields').disabled=busy=false;render();}
};

// Treat the editor as plain text, including MDX syntax and import statements.
function escapeText(s) {
  return s.replace(/^[a-zA-Z]|[!-/:-@\x5b-\x60{-~]/g, c=>'&#'+c.charCodeAt(0)+';');
}
function markdown(item,slug,paths) {
  const {title,hall,category,number,date,label,written,blocks}=item;
  const data={title,slug:'/'+slug,museum_hall:hall,category,specimen:number,date,hide_table_of_contents:true};
  const lines=Object.entries(data).map(([k,v])=>k+': '+JSON.stringify(v));
  const body=blocks.map(s=>paths.has(s) ? '!['+escapeText(title)+']('+paths.get(s)+')' :
    s.split('\n').map(line=>escapeText(line.trim())).join('  \n')).join('\n\n');
  const text=category==='诗歌' ? '<div className="poem">\n\n'+body+'\n\n</div>' : body;
  return ['---',...lines,'---','','<p className="writing-date">'+escapeText(label)+'　写于 <time dateTime="'+date+'">'+written+'</time></p>',
    '',text,'','[← 返回'+escapeText(category || halls[hall])+'目录](/'+hall+'/'+(category?'?category='+encodeURIComponent(category).replaceAll('(','%28').replaceAll(')','%29'):'')+')',''].join('\n');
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
  const item=entry();
  if(!item.title || !item.blocks.length) return status('请填写标题和正文。');
  if((item.title+'\n'+value('body')).includes(token)) return status('稿件中包含当前登录令牌，请移除后再发布。');
  if(item.blocks.some(b=>/^\[图片\d+\]$/.test(b) && !photos.has(b))) return status('存在失效的图片标记，请重新插入。');
  if(!confirm('将《'+item.title+'》公开发布到'+item.label+'？文章与配图将进入公开仓库。')) return;
  $('fields').disabled=$('exit').disabled=busy=true;
  try {
    status('正在核对馆藏编号…');
    const head=await currentHead();
    const slug=item.hall+'-'+crypto.randomUUID();
    const tree=[], paths=new Map();
    for(const marker of new Set(item.blocks.filter(s=>photos.has(s)))) {
      status('正在上传 '+marker+'…');
      const blob=photos.get(marker).blob;
      const path='/img/entries/'+slug+'-'+paths.size+(blob.type==='image/webp'?'.webp':'.png');
      const {sha}=await api(repo+'/git/blobs',{encoding:'base64',content:await base64(blob)});
      paths.set(marker,path);
      tree.push({path:'static'+path,mode:'100644',type:'blob',sha});
    }
    status('正在提交馆藏…');
    tree.push({path:'content/'+item.hall+'/'+slug+'.md',type:'blob',mode:'100644',content:markdown(item,slug,paths)});
    await commitFiles(head,tree,'收录《'+item.title+'》');
    dirty=false;
    status('已提交，等待网站构建。');
    for(const [text,url] of [['查看部署','https://github.com/'+repo.slice(7)+'/actions'],['文章地址','/collection/'+slug+'/']]) {
      const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener';a.textContent=text;
      $('status').append('　',a);
    }
    const again=document.createElement('button'); again.textContent='再写一篇';
    again.onclick=async()=>{
      try {await sync();} catch {status('目录暂不可用，请稍后刷新。');return;}
      for(const photo of photos.values()) URL.revokeObjectURL(photo.url);
      photos.clear(); $('body').value=$('title').value=''; $('fields').disabled=false;status('');render();
    };
    $('status').append('　',again);
  } catch(e) {status(e.message+' 稿件仍在本页，请先核对仓库再重试。');$('fields').disabled=false;}
  finally {busy=$('exit').disabled=false;window.scrollTo(0,0);}
};
