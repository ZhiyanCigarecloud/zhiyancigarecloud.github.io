// Keep the compressed pixels, ICC profile and animation. Rebuild only orientation.
function orientation(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const le = bytes[0] === 73;
  const short = i => view.getUint16(i, le);
  if (bytes.length < 8 || short(2) !== 42) return 1;
  const start = view.getUint32(4, le);
  if (start + 2 > bytes.length) return 1;
  for (let i = start + 2, n = short(start); n-- && i + 12 <= bytes.length; i += 12) {
    if (short(i) === 274 && short(i + 2) === 3) {
      const value = short(i + 8);
      if (value >= 1 && value <= 8) return value;
    }
  }
  return 1;
}

function cleanExif(bytes) {
  const prefix = String.fromCharCode(...bytes.subarray(0,6)) === 'Exif\0\0' ? 6 : 0;
  const value = orientation(bytes.subarray(prefix));
  return Uint8Array.of(...bytes.subarray(0,prefix),73,73,42,0,8,0,0,0,1,0,
    18,1,3,0,1,0,0,0,value,0,0,0,0,0,0,0);
}

function crc32(data) {
  let crc = -1;
  for (const b of data) {
    crc ^= b;
    for (let i=0;i<8;i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return ~crc;
}

export async function privatePhoto(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const tag = i => String.fromCharCode(...bytes.subarray(i,i+4));
  const invalid = () => { throw Error('图片格式异常，请重新导出。'); };
  const parts = [];
  if (blob.type === 'image/jpeg' && view.getUint16(0) === 0xffd8) {
    parts.push(bytes.subarray(0,2));
    // Traverse progressive scans too. FF00 and restart markers belong to the scan.
    let pos = 2;
    while (pos < bytes.length) {
      if (bytes[pos] !== 255) invalid();
      while (bytes[pos+1] === 255) pos++;
      const marker = bytes[pos+1];
      if (marker === 217) {
        parts.push(bytes.subarray(pos,pos+2));
        return new Blob(parts,{type:blob.type});
      }
      const size = view.getUint16(pos+2);
      let end = pos+2+size;
      if (size < 2 || end > bytes.length) invalid();
      if (marker === 218) {
        while (end < bytes.length && (bytes[end] !== 255 || bytes[end+1] === 0 ||
          (bytes[end+1] >= 208 && bytes[end+1] <= 215))) end++;
      }
      if (marker === 225 && tag(pos+4) === 'Exif') {
        const exif = cleanExif(bytes.subarray(pos+4,end));
        parts.push(Uint8Array.of(255,225,0,exif.length+2),exif);
      } else if (marker !== 225 && marker !== 237 && marker !== 254) {
        parts.push(bytes.subarray(pos,end));
      }
      pos = end;
    }
    invalid();
  }
  const webp = blob.type === 'image/webp' && tag(0)==='RIFF' && tag(8)==='WEBP';
  if (!webp && !(blob.type === 'image/png' && tag(0)==='\x89PNG')) invalid();
  const header = bytes.slice(0,webp ? 12 : 8);
  parts.push(header);
  for (let pos=header.length; pos<bytes.length;) {
    const name = tag(pos+(webp ? 0 : 4));
    const size = view.getUint32(pos+(webp ? 4 : 0),webp);
    const end = pos+8+size+(webp ? size%2 : 4);
    if (end > bytes.length) invalid();
    if (name === (webp ? 'EXIF' : 'eXIf')) {
      const exif = cleanExif(bytes.subarray(pos+8,pos+8+size));
      const chunk = new Uint8Array(8+exif.length+(webp ? 0 : 4));
      chunk.set(bytes.subarray(pos,pos+8));
      chunk.set(exif,8);
      const out = new DataView(chunk.buffer);
      out.setUint32(webp ? 4 : 0,exif.length,webp);
      if (!webp) out.setUint32(chunk.length-4,crc32(chunk.subarray(4,-4)));
      parts.push(chunk);
    } else if (!['XMP ','tEXt','iTXt','zTXt'].includes(name)) {
      if (webp && name==='VP8X') bytes[pos+8] &= ~4;
      parts.push(bytes.subarray(pos,end));
    }
    pos=end;
    if (!webp && name==='IEND') break;
  }
  if (webp) new DataView(header.buffer).setUint32(4,parts.reduce((n,b)=>n+b.length,-8),true);
  return new Blob(parts,{type:blob.type});
}
