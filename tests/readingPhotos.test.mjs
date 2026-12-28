import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, readFile, rm, copyFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import sharp from 'sharp';

test('published previews preserve transparency, cap sizes and leave originals intact',async t=>{
  const root=await mkdtemp(join(process.cwd(),'.photo-test-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  for(const dir of ['scripts','static/img/entries','content'])await mkdir(join(root,dir),{recursive:true});
  const script=join(root,'scripts/prepare-images.mjs');
  await copyFile('scripts/prepare-images.mjs',script);
  const file='/img/entries/sample.png';
  const input=await sharp({create:{width:900,height:1800,channels:4,background:'#3462ac80'}}).png().toBuffer();
  await writeFile(join(root,'static',file),input);
  await writeFile(join(root,'content/photo.md'),'![photo]('+file+')');
  execFileSync(process.execPath,[script]);
  const manifest=JSON.parse(await readFile(join(root,'scripts/reading-images.json'),'utf8'));
  const sizes=[];
  for(const variant of manifest[file].variants){
    const meta=await sharp(join(root,'static',variant.url)).metadata();
    assert.equal(meta.hasAlpha,true);
    assert.equal(meta.width,variant.width);
    sizes.push([meta.width,meta.height]);
  }
  assert.deepEqual(sizes,[[320,640],[640,1280]]);
  assert.deepEqual(await readFile(join(root,'static',file)),input);
});
