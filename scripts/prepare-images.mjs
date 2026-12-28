import sharp from 'sharp';
import {readdir, mkdir, readFile, writeFile, stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const dest = 'static/img/reading-previews';
await mkdir(dest,{recursive:true});
const catalog = {};
const sources = new Set();
for (const file of await readdir('content',{recursive:true})) {
  if (!/\.mdx?$/.test(file)) continue;
  const text = await readFile('content/'+file,'utf8');
  for (const [url] of text.matchAll(/\/img\/(?:entries|ppc|nanjing|suzhou|beijing)\/[\w.-]+\.(?:webp|jpe?g|png)\b/gi)) sources.add(url);
}
for (const url of [...sources].sort()) {
  const bytes = await readFile('static'+url);
  const photo = sharp(bytes);
  const info = await photo.metadata();
  if ((info.pages ?? 1)>1) continue; // Do not flatten an animation.
  const {width,height} = info.autoOrient ?? info;
  const key = createHash('sha256').update('webp-82-v1').update(bytes).digest('hex').slice(0,20);
  const variants = [];
  for (const edge of [640,1280]) {
    const path = dest+'/'+key+'-'+edge+'.webp';
    if (!await stat(path).catch(()=>null)) {
      await photo.clone().autoOrient().resize(edge,edge,{fit:'inside',withoutEnlargement:true})
        .webp({quality:82,alphaQuality:100}).toFile(path);
    }
    const meta = await sharp(path).metadata();
    variants.push({url:path.slice('static'.length),width:meta.width});
    if (edge >= Math.max(width,height)) break;
  }
  catalog[url]={width,height,variants};
}
await writeFile('scripts/reading-images.json',JSON.stringify(catalog));
console.log('Prepared responsive images:',Object.keys(catalog).length);
