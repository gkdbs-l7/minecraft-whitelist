import net from 'node:net';
function packet(id,type,text){const body=Buffer.from(text,'utf8'),buffer=Buffer.alloc(body.length+14);buffer.writeInt32LE(body.length+10,0);buffer.writeInt32LE(id,4);buffer.writeInt32LE(type,8);body.copy(buffer,12);return buffer}
export function command(config,text){return new Promise((resolve,reject)=>{
 let data=Buffer.alloc(0),authenticated=false,output='',ended=false,probeSent=false;
 const socket=net.createConnection({host:config.host,port:config.port});
 const timer=setTimeout(()=>finish(new Error('RCON_TIMEOUT')),6000);
 function finish(error){if(ended)return;ended=true;clearTimeout(timer);socket.destroy();error?reject(error):resolve(output)}
 socket.on('error',()=>finish(new Error('RCON_UNAVAILABLE')));
 socket.on('close',()=>{if(!ended)finish(new Error('RCON_CLOSED'))});
 socket.on('connect',()=>socket.write(packet(1,3,config.password)));
 socket.on('data',chunk=>{data=Buffer.concat([data,chunk]);if(data.length>1048576)return finish(new Error('RCON_RESPONSE_TOO_LARGE'));
  while(data.length>=4){const size=data.readInt32LE(0);if(size<10||size>1048576)return finish(new Error('RCON_BAD_PACKET'));if(data.length<size+4)break;
   const current=data.subarray(0,size+4);data=data.subarray(size+4);const id=current.readInt32LE(4),type=current.readInt32LE(8),body=current.subarray(12,current.length-2).toString('utf8');
   if(id===-1)return finish(new Error('RCON_AUTH_FAILED'));
   if(!authenticated&&id===1&&type===2){authenticated=true;socket.write(packet(2,2,text));}
   else if(authenticated&&id===2){output+=body;if(!probeSent){probeSent=true;socket.write(packet(3,200,''));}if(output.length>1048576)return finish(new Error('RCON_RESPONSE_TOO_LARGE'));}
   else if(authenticated&&id===3)return finish();
  }
 });
})}
export function whitelistNames(output){if(output.trim()==='There are no whitelisted players')return [];const match=output.trim().match(/^There are (\d+) whitelisted player(?:s|\(s\))?(?::\s*([\s\S]*))?$/);if(!match)throw new Error('RCON_UNEXPECTED_LIST');const names=(match[2]||'').split(',').map(name=>name.trim()).filter(Boolean);if(names.length!==Number(match[1])||names.some(name=>!/^\w{3,16}$/.test(name)))throw new Error('RCON_UNEXPECTED_LIST');return names}
