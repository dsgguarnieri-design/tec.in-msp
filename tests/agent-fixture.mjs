import {readFileSync} from 'node:fs';
import {transformSync} from 'esbuild';
// Test-only agent payload: no company credentials, endpoint or shared secret.
const source=readFileSync(new URL('../base44/functions/generateAgentScript/entry.ts',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
const factory=new Function('Deno',transformSync(source,{loader:'ts',target:'es2022'}).code+';return buildPs1Script;');
const builder=factory({serve(){},env:{get(){return '';}}});
const urls=new Proxy({}, {get(){return 'https://test.invalid/no-network';}});
process.stdout.write(Buffer.from(builder('test-client','Test','Test','4.10.11',urls,''),'utf8').toString('base64'));
