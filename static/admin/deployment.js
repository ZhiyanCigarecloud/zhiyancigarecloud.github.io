// A successful build alone is insufficient: confirm the version actually served by Pages.
export async function deploymentState(sha, live, compare, runs) {
  if(live===sha)return 'live';
  if(live && (await compare(sha,live).catch(()=>null))?.status==='ahead')return 'live';
  const latest=(await runs(sha).catch(()=>null))?.workflow_runs?.[0];
  if(latest?.status==='completed' && ['failure','timed_out','action_required'].includes(latest.conclusion))return 'failed';
  return 'waiting';
}
