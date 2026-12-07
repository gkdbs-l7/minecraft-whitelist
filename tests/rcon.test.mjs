import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {command} from '../server/rcon.mjs';
function packet(id,type,text){const b=Buffer.from(text),p=Buffer.alloc(b.length+14);p.writeInt32LE(b.length+10);p.writeInt32LE(id,4);p.writeInt32LE(type,8);b.copy(p,12);return p}
test('RCON reads fragmented packets, authenticates, collects multipart output and ends at probe',async()=>{
 const sockets=new Set();const server=net.createServer(socket=>{sockets.add(socket);socket.on('close',()=>sockets.delete(socket));let data=Buffer.alloc(0);socket.on('data',chunk=>{data=Buffer.concat([data,chunk]);while(data.length>=4){const size=data.readInt32LE(0);if(data.length<size+4)return;const p=data.subarray(0,size+4);data=data.subarray(size+4);const id=p.readInt32LE(4),type=p.readInt32LE(8),body=p.subarray(12,p.length-2).toString();if(type===3){assert.equal(body,'fixture-password');socket.write(packet(id,2,''))}else if(type===2){assert.equal(body,'whitelist list');const first=packet(id,0,'There are 1 whitelisted ');socket.write(first.subarray(0,7));setTimeout(()=>socket.write(Buffer.concat([first.subarray(7),packet(id,0,'players: Steve')])),5)}else{assert.equal(type,200);socket.write(packet(id,0,'Unknown request c8'))}}})});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 try{const result=await command({host:'127.0.0.1',port:server.address().port,password:'fixture-password'},'whitelist list');assert.equal(result,'There are 1 whitelisted players: Steve')}finally{for(const s of sockets)s.destroy();await new Promise(resolve=>server.close(resolve))}
});
