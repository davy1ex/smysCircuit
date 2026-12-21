import {mkdirSync} from 'node:fs';
if(!process.argv.includes('--allow-live-local')) {console.error('Pass --allow-live-local to run live network diagnostics.');process.exit(1);}
mkdirSync('.data',{recursive:true});
import {lookup} from 'node:dns/promises';
import {connect} from 'node:tls';
import {request} from 'node:https';
import {writeFileSync} from 'node:fs';
import {BraveResearchGateway,publicIPv4,pinnedIPv4Options} from '../apps/server/src/modules/research/gateway.ts';
const urls=['https://example.com/','https://www.iana.org/domains/reserved','https://www.rfc-editor.org/rfc/rfc9110','https://lmstudio.ai/','https://www.reddit.com/r/LocalLLaMA/'];
const env=Object.fromEntries(['HTTPS_PROXY','HTTP_PROXY','ALL_PROXY','NO_PROXY','https_proxy','http_proxy','all_proxy','no_proxy','NODE_USE_ENV_PROXY','NODE_EXTRA_CA_CERTS','SSL_CERT_FILE'].filter(k=>process.env[k]).map(k=>[k,k.toLowerCase().includes('proxy') && !k.toLowerCase().includes('no_proxy') && k!=='NODE_USE_ENV_PROXY'?(()=>{try{const u=new URL(process.env[k]);return u.protocol+'//'+u.hostname+(u.port?':'+u.port:'');}catch{return 'set';}})():'set']));
const gateway=new BraveResearchGateway({});
const err=e=>({code:e.code??e.cause?.code??null,message:e.message?.slice(0,250)});
async function probe(url) {
 const result={url};
 const u=new URL(url);
 try {
  const addresses=await Promise.race([lookup(u.hostname,{all:true,family:4}),new Promise((_,j)=>setTimeout(()=>j(Error('DNS timeout')),8000))]);
  result.dns=addresses.map(a=>a.address);if(!addresses.length||addresses.some(a=>!publicIPv4(a.address))) {result.blocked=true;return result;}
  const address=addresses[0].address;
  result.tls=await new Promise(r=>{const s=connect({host:address,port:443,servername:u.hostname,rejectUnauthorized:true});const timer=setTimeout(()=>{s.destroy();r({error:'TLS timeout'});},8000);s.on('secureConnect',()=>{clearTimeout(timer);r({authorized:s.authorized,protocol:s.getProtocol()});s.destroy();});s.on('error',e=>{clearTimeout(timer);r(err(e));});});
  result.http=await new Promise(r=>{const q=request(u,{method:'GET',headers:{'accept-encoding':'identity'},signal:AbortSignal.timeout(10000),...pinnedIPv4Options(address)},s=>{r({status:s.statusCode,location:s.headers.location??null});s.destroy();});q.on('error',e=>r(err(e)));q.end();});
 } catch(e) {result.dnsError=err(e);}
 try {const text=await gateway.read(url,AbortSignal.timeout(16000));result.gateway={status:'read',length:text.length,text};}catch(e){result.gateway={status:'failed',...err(e)};}
 return result;
}
const results=await Promise.all(urls.map(probe));
writeFileSync('.data/c008-network-probe.json',JSON.stringify({time:new Date().toISOString(),node:process.version,env,results},null,2));
console.log(JSON.stringify({env,results:results.map(r=>({...r,gateway:r.gateway?.status==='read'?{status:'read',length:r.gateway.length}:r.gateway}))},null,2));
