export async function deploymentState(sha, catalog, compare, runs, path, source, read){
  const live=catalog?.sha;
  if(live && (live===sha || (await compare(sha,live).catch(()=>null))?.status==='ahead')){
    if(!catalog.entries?.some(r=>r.path===path)||!source)return 'changed';
    try{
      const deployed=await read(path,live);
      return deployed===source.replace(/\r\n/g,'\n')?'live':'changed';
    }catch{return 'waiting';}
  }
  const latest=(await runs(sha).catch(()=>null))?.workflow_runs?.[0];
  if(latest?.status==='completed' && ['failure','timed_out','action_required'].includes(latest.conclusion))return 'failed';
  return 'waiting';
}
