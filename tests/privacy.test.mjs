import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {privatePhoto} from '../static/admin/privacy.js';

for (const format of ['jpeg','webp','png']) {
  test(format+' removes GPS metadata without changing orientation or pixels', async()=>{
    const input = await sharp({create:{width:34,height:50,channels:4,background:'#3462ac80'}})
      .withMetadata({orientation:6})
      .withExifMerge({IFD3:{GPSLatitudeRef:'N',GPSLatitude:'31/1 11/1 0/1',GPSMapDatum:'secret-location'}})
      .toFormat(format,{progressive:true}).toBuffer();
    assert.ok(input.includes('secret-location'));
    const result = await privatePhoto(new Blob([input],{type:'image/'+format}));
    const output = Buffer.from(await result.arrayBuffer());
    assert.ok(!output.includes('secret-location'));
    assert.equal((await sharp(output).metadata()).orientation,6);
    const pixels = b=>sharp(b).autoOrient().raw().toBuffer();
    assert.deepEqual(await pixels(output),await pixels(input));
  });
}
