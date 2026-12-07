import {createHash,timingSafeEqual} from 'node:crypto';
import {mkdir,appendFile} from 'node:fs/promises';
import {command,whitelistNames} from './rcon.mjs';
const digest=value=>createHash('sha256').update(String(value)).digest();
export const secretEqual=(a,b)=>timingSafeEqual(digest(a),digest(b));
export function createService(env,execute=command){
 const configured=Boolean(env.INVITE_CODE&&env.RCON_PASSWORD&&env.RCON_HOST);
 const config={host:env.RCON_HOST,port:Number(env.RCON_PORT||25575),password:env.RCON_PASSWORD};
 const clients=new Map();let queue=Promise.resolve();let pending=0;
 async function audit(record){const dir=env.DATA_DIR||'data';await mkdir(dir,{recursive:true});await appendFile(dir+'/registrations.jsonl',JSON.stringify({at:new Date().toISOString(),...record})+'\n',{mode:0o600})}
 return {configured,async register(body,ip){
  if(!configured)return {status:503,body:{code:'NOT_CONFIGURED',message:'아직 서버가 연결되지 않았어요. 운영자에게 알려주세요.'}};
  const now=Date.now();for(const[key,value]of clients)if(value.reset<=now)clients.delete(key);
  const state=clients.get(ip)||{count:0,reset:now+600000};if(clients.size>5000&&!clients.has(ip))return {status:429,body:{message:'요청이 많아요. 잠시 후 다시 시도해 주세요.'}};
  state.count++;clients.set(ip,state);if(state.count>8)return {status:429,body:{code:'RATE_LIMITED',message:'요청이 많아요. 10분 후 다시 시도해 주세요.'}};
  if(!body||typeof body.inviteCode!=='string'||body.inviteCode.length>128||!secretEqual(body.inviteCode,env.INVITE_CODE))return {status:403,body:{code:'INVALID_INVITE',message:'초대 코드가 맞지 않아요.'}};
  const nickname=typeof body.nickname==='string'?body.nickname.trim():'';
  if(!/^[A-Za-z0-9_]{3,16}$/.test(nickname))return {status:400,body:{code:'INVALID_NICKNAME',message:'닉네임은 영문, 숫자, 밑줄로 3–16자 입력해 주세요.'}};
  if(pending>=20)return {status:503,body:{message:'등록 요청을 처리 중이에요. 잠시 후 다시 시도해 주세요.'}};
  pending++;
  const task=queue.then(async()=>{
   let attempted=false;
   try{
    const before=whitelistNames(await execute(config,'whitelist list'));const existing=before.find(name=>name.toLowerCase()===nickname.toLowerCase());
    if(existing)return {status:200,body:{nickname:existing,alreadyRegistered:true,serverAddress:env.SERVER_ADDRESS||''}};
    await audit({nickname,status:'requested'});attempted=true;
    await execute(config,'whitelist add '+nickname);
    const after=whitelistNames(await execute(config,'whitelist list'));const registered=after.find(name=>name.toLowerCase()===nickname.toLowerCase());
    if(!registered){await audit({nickname,status:'not_added'});return {status:400,body:{code:'INVALID_NICKNAME',message:'등록하지 못했어요. 실제 Java Edition 닉네임인지 확인해 주세요.'}}}
    await audit({nickname:registered,status:'registered'});return {status:200,body:{nickname:registered,alreadyRegistered:false,serverAddress:env.SERVER_ADDRESS||''}};
   }catch(error){
    if(attempted){try{const actual=whitelistNames(await execute(config,'whitelist list')).find(name=>name.toLowerCase()===nickname.toLowerCase());if(actual){await audit({nickname:actual,status:'registered_after_recheck'});return {status:200,body:{nickname:actual,alreadyRegistered:false,serverAddress:env.SERVER_ADDRESS||''}}}}catch{}}
    console.error(JSON.stringify({event:'registration_failed',reason:error.code||error.message}));
    return {status:503,body:{code:'SERVER_UNAVAILABLE',message:'서버 등록 결과를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.'}};
   }
  });queue=task.catch(()=>{}).finally(()=>{pending--});return task;
 }};
}
