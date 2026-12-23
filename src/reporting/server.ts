import {createServer} from 'node:http';
import {renderBriefing,evidenceView} from './demo.ts';
export function dashboard(){return createServer((req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
 const addr=req.socket.localPort;
 if(req.headers.host!==`127.0.0.1:${addr}`){res.writeHead(403).end();return;}
 if(req.method!=='GET'){res.writeHead(405,{Allow:'GET'}).end();return;}
 if(req.url!=='/'&&req.url!=='/report.json'){res.writeHead(404).end();return;}
 try{const e=evidenceView();const json=req.url==='/report.json';res.writeHead(200,{'Content-Type':json?'application/json':'text/html; charset=utf-8'}).end(json?JSON.stringify(e):renderBriefing(e));}
 catch{res.writeHead(503,{'Content-Type':'text/plain'}).end('Evidence unavailable. Check local coordinator receipts.');}
});}
if(import.meta.main){const server=dashboard();server.listen(0,'127.0.0.1',()=>{const a=server.address();if(a&&typeof a==='object')console.log(`NightWatch dashboard: http://127.0.0.1:${a.port}/`);});}
