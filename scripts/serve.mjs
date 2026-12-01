import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../dist');
const port=Number(process.env.TOKYO3_PORT||5174),host='127.0.0.1';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.glb':'model/gltf-binary','.json':'application/json; charset=utf-8','.svg':'image/svg+xml'};
try{await stat(path.join(root,'index.html'));}catch{console.error('找不到成品目录 dist。请在工程目录执行 npm ci，再执行 npm run model 和 npm run build。');process.exit(1);}
function openURL(url){const command=process.platform==='darwin'?'open':process.platform==='win32'?'explorer':'xdg-open';execFile(command,[url],()=>{});}
const server=http.createServer(async(req,res)=>{
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return;}
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/__tokyo3_health'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({app:'tokyo-iii-diorama',version:'0.6.1'}));return;}
  let relative;try{relative=decodeURIComponent(url.pathname);}catch{res.writeHead(400);res.end();return;}
  let file=path.resolve(root,'.'+relative);if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
  try{
    const s=await stat(file);if(s.isDirectory())file=path.join(file,'index.html');
    const data=await readFile(file);res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':data.length,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});res.end(req.method==='HEAD'?undefined:data);
  }catch{res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});res.end('未找到文件');}
});
server.on('error',async error=>{
  if(error.code==='EADDRINUSE'){
    try{const response=await fetch(`http://${host}:${port}/__tokyo3_health`);const info=await response.json();if(info.app==='tokyo-iii-diorama'){console.log(`模型已经运行：http://${host}:${port}`);if(process.argv.includes('--open'))openURL(`http://${host}:${port}`);process.exit(0);}}catch{}
    console.error(`端口 ${port} 被其他程序使用。可用 TOKYO3_PORT=5175 node scripts/serve.mjs --open 另起端口。`);
  }else console.error(error.message);process.exit(1);
});
server.listen(port,host,()=>{const url=`http://${host}:${port}`;console.log(`第三新东京市已启动：${url}\n保持此窗口打开；按 Ctrl+C 停止。`);if(process.argv.includes('--open'))openURL(url);});
process.on('SIGINT',()=>server.close(()=>process.exit(0)));
