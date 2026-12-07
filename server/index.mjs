import http from 'node:http';
import {isIP} from 'node:net';
import worker,{json} from '../worker/index.js';
import {createService,secretEqual} from './service.mjs';
const env=process.env,service=createService(env),bridge=env.MODE==='bridge';
if(bridge&&!env.BRIDGE_TOKEN)throw new Error('BRIDGE_TOKEN is required in bridge mode');
const server=http.createServer(async(req,res)=>{
 try{
 const base='http://'+(req.headers.host||'localhost'),url=new URL(req.url,base);
 let bytes=0;const chunks=[];for await(const chunk of req){bytes+=chunk.length;if(bytes>2048){res.writeHead(413,{'Content-Type':'application/json'});res.end(JSON.stringify({message:'입력 내용이 너무 길어요.'}));return}chunks.push(chunk)}const body=Buffer.concat(chunks).toString('utf8');
 const request=new Request(url,{method:req.method,headers:req.headers,...(['GET','HEAD'].includes(req.method)?{}:{body})});let response;
 if(bridge&&(!req.headers.authorization||!secretEqual(req.headers.authorization,'Bearer '+env.BRIDGE_TOKEN)))response=json({message:'Unauthorized'},401);
 else if((bridge&&url.pathname==='/health')||(!bridge&&url.pathname==='/api/status'))response=req.method==='GET'?json({configured:service.configured}):json({message:'Method not allowed'},405);
 else if(url.pathname===(bridge?'/register':'/api/register')&&req.method==='POST'){
  if(!bridge&&req.headers.origin!==(env.PUBLIC_ORIGIN||url.origin))response=json({message:'페이지를 새로고침한 후 다시 시도해 주세요.'},403);
  else if(!req.headers['content-type']?.startsWith('application/json'))response=json({message:'잘못된 요청이에요.'},415);
  else{let payload;try{payload=JSON.parse(body)}catch{response=json({message:'잘못된 요청이에요.'},400)}
   if(!response){let ip=bridge?req.headers['x-client-ip']||'unknown':req.socket.remoteAddress;if(!bridge&&env.TRUST_PROXY==='loopback'&&['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)){const forwarded=String(req.headers['x-forwarded-for']||'').split(',').at(-1).trim();if(isIP(forwarded))ip=forwarded;}const result=await service.register(payload,ip);response=json(result.body,result.status)}
  }
 }else response=bridge?json({message:'Not found'},404):await worker.fetch(request,{});
 res.writeHead(response.status,Object.fromEntries(response.headers));res.end(req.method==='HEAD'?'':Buffer.from(await response.arrayBuffer()));
 }catch{res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({message:'요청을 처리하지 못했어요.'}))}
});
server.requestTimeout=10000;server.headersTimeout=10000;
const port=Number(env.PORT||3000),host=env.HOST||'127.0.0.1';server.listen(port,host,()=>console.log('Local: http://'+host+':'+port));
