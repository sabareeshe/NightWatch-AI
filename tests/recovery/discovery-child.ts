import {discoveryCycle} from '../../src/workflows/discovery.ts';
await discoveryCycle(process.argv[2],async url=>Response.json(String(url).includes('issues/search')?{paging:{pageIndex:1,total:0},issues:[]}:{analyses:[{key:'fixture',revision:'a'.repeat(40)}]}),'fixture',async id=>{process.send?.(id); await new Promise(()=>setInterval(()=>{},60000));});
