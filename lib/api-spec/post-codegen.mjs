import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const filePath = resolve(__dirname, '../api-client-react/src/generated/api.ts');

let code = readFileSync(filePath, 'utf8');

const marker = 'query?: UseQueryOptions<';
const replacement = 'query?: Partial<UseQueryOptions<';

let modified = 0;
let pos = 0;
let output = '';

while (pos < code.length) {
  const idx = code.indexOf(marker, pos);
  if (idx === -1) {
    output += code.slice(pos);
    break;
  }

  output += code.slice(pos, idx) + replacement;

  let searchPos = idx + marker.length;
  let depth = 1;

  while (searchPos < code.length && depth > 0) {
    if (code[searchPos] === '<') depth++;
    else if (code[searchPos] === '>') {
      depth--;
      if (depth === 0) {
        output += code.slice(idx + marker.length, searchPos + 1);
        output += ' >';
        searchPos++;
        modified++;
        break;
      }
    }
    searchPos++;
  }

  pos = searchPos;
}

writeFileSync(filePath, output);
console.log(`post-codegen: wrapped ${modified} UseQueryOptions with Partial<>`);
