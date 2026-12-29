import {test} from 'node:test';
import assert from 'node:assert/strict';
import {previewNumber,permanentLink,recount} from '../static/admin/numbering.js';
import {uploadDraft,downloadDraft,cloudRepository} from '../static/admin/cloud-drafts.js';

test('same-day preview matches publication and edits keep their position',async()=>{
  const a={hall:'wild',category:'LIVE夜记',date:'2026-04-04',path:'a',sourceSlug:'wild-b4ec0e23-7f21-40d5-8447-95d87f8bd0a1',sourceNumber:'002'};
  const c={entries:[a],categories:{wild:[a.category]},categoryCodes:{'wild/LIVE夜记':'live'}};
  recount(c);
  const url=await permanentLink(a);
  assert.equal(url,'/s/97eef4cdbdc93ad9/');
  const n=previewNumber(c,null,a.hall,a.category,a.date);
  assert.equal(n.number,'002');
  const b={...a,...n,path:'b',sourceSlug:'wild-0000'};
  c.entries.push(b);
  recount(c);
  assert.equal(b.number,n.number);
  assert.equal(previewNumber(c,a,a.hall,a.category,a.date).number,'001');
  c.entries.push({...a,path:'c',sourceSlug:'wild-123',date:'2025-01-01'});
  recount(c);
  assert.equal(a.number,'002');
  assert.equal(await permanentLink(a),url);
});

test('cloud round trip keeps pending publication and accepts older drafts',async t=>{
  const sha='a'.repeat(40);
  let payload;
  const old=globalThis.FileReader;
  t.after(()=>{if(old)globalThis.FileReader=old;else delete globalThis.FileReader;});
  globalThis.FileReader=class {
    async readAsDataURL(blob){
      this.result='data:application/json;base64,'+Buffer.from(await blob.arrayBuffer()).toString('base64');
      this.onload();
    }
  };
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    if(opts.method==='PUT'){
      payload=JSON.parse(Buffer.from(JSON.parse(opts.body).content,'base64').toString());
      return Response.json({content:{sha}});
    }
    if(url.includes('/git/blobs/'))return Response.json(payload);
    return Response.json({full_name:cloudRepository,private:true,visibility:'private',has_pages:false,permissions:{push:true}});
  });
  const draft={revision:'1',title:'例',body:'文',hall:'wild',images:[],submitted:sha,original:{baseSha:sha,source:'文',record:{path:'content/wild/a.md'}}};
  await uploadDraft('mock','current',draft);
  assert.deepEqual(await downloadDraft('mock','current',sha),draft);
  delete payload.draft.submitted;
  assert.equal((await downloadDraft('mock','current',sha)).submitted,undefined);
});
