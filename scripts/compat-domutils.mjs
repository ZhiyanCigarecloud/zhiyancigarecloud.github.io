// css-select 5 and cheerio-select 2 still use the former domutils re-exports.
// Keep the patched domutils release, restoring only those type guards at install.
import {readFile, appendFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const entry = fileURLToPath(import.meta.resolve('domutils'));
const guards = 'export {isTag, isCDATA, isText, isComment, isDocument, hasChildren} from "domhandler";';
const source = await readFile(entry, 'utf8');
if (!source.includes(guards) && !(await import('domutils')).isTag) {
  if (!entry.endsWith('domutils/dist/index.js')) throw Error('Review domutils compatibility');
  await appendFile(entry,'\n'+guards+'\n');
}
