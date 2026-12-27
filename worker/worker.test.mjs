import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {test} from "node:test";
const sourcePath = process.argv[2] || new URL("./preparado_worker.js", import.meta.url);
let source = readFileSync(sourcePath, "utf8");
const digest = c=>createHash("sha256").update(c).digest("hex");
const E="PB-TEST-ONLY-0001", C="PC-TEST-ONLY-0002";
// Inject only fictional entitlements into the in-memory test module.
source = source.replace(/^const COD_E = .*$/m, "const COD_E = new Set(["+JSON.stringify(digest(E))+"]);")
  .replace(/^const COD_C = .*$/m, "const COD_C = new Set(["+JSON.stringify(digest(C))+"]);");
const {default: worker} = await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));
const origin="https://ernandes-sobreira.github.io";
const req=(body, opts={})=>new Request("https://worker.invalid/", {
  method:opts.method||"POST",headers:{Origin:opts.origin||origin,"Content-Type":"application/json","CF-Connecting-IP":"192.0.2.7"},
  ...(!["GET","OPTIONS"].includes(opts.method)?{body:JSON.stringify(body)}:{})
});
const kv=()=>{const data=new Map();return {get:async k=>data.get(k)||null,put:async(k,v)=>data.set(k,v),data};};
const env=()=>({ANTHROPIC_API_KEY:"mock-never-sent",OPENALEX_API_KEY:"mock-never-sent",LIMITE:kv()});
const rs=Array.from({length:3},(_,i)=>({id:"q"+(i+1),q:"Questão de teste "+i,r:""}));
const doc="Texto fictício de teste. ".repeat(100);
const call=(b,e)=>worker.fetch(req(b),e);
let calls=0, reply=null;
globalThis.fetch=async (url, opts)=>{
  calls++;
  if(String(url).startsWith("https://api.openalex.org/")) return Response.json({results:[1,2,3,4,5],group_by:[]});
  assert.equal(String(url),"https://api.anthropic.com/v1/messages");
  const b=JSON.parse(opts.body);
  assert.equal(b.messages[0].role,"user");
  return Response.json({content:[{type:"text",text:JSON.stringify(reply)}],model:"MOCK"});
};
test("CORS preflight, unknown origin, unsupported method",async()=>{
  assert.equal((await worker.fetch(req(null,{method:"OPTIONS"}),{})).status,204);
  assert.equal((await worker.fetch(req(null,{method:"OPTIONS",origin:"https://invalid.example"}),{})).status,403);
  assert.equal((await worker.fetch(req(null,{method:"GET"}),{})).status,405);
});
test("null/array/scalar and unknown action: 400 before paid calls",async()=>{
  const n=calls;
  for(const b of [null,[],2,"texto",{acao:"qualquer"}]) assert.equal((await call(b,env())).status,400);
  assert.equal(calls,n);
});
test("missing keys or usage storage: fail closed",async()=>{
  assert.equal((await call({respostas:rs},{})).status,503);
  assert.equal((await call({respostas:rs},{ANTHROPIC_API_KEY:"mock"})).status,503);
});
test("invalid code / invalid number of answers / duplicate IDs",async()=>{
  const n=calls,e=env();
  assert.equal((await call({codigo:"TESTE-INVALIDO",respostas:rs},e)).status,403);
  assert.equal((await call({respostas:[rs[0]]},e)).status,400);
  assert.equal((await call({respostas:[rs[0],rs[0]]},e)).status,400);
  assert.equal(calls,n);
});
test("free plan: two answers, three/day, no paid code",async()=>{
 const e=env();reply={itens:rs.slice(0,2).map(r=>({id:r.id,resposta:"simulada"}))};
 for(let i=0;i<3;i++){let r=await call({acao:"corrigir",respostas:rs},e);assert.equal(r.status,200);let j=await r.json();assert.equal(j.plano,"gratis");assert.equal(j.itens.length,2);}
 assert.equal((await call({respostas:rs},e)).status,429);
});
test("Essencial complete response consumes two uses, incomplete response consumes no code",async()=>{
 const e=env();reply={itens:[{id:"q1"}]};
 let r=await call({codigo:E,respostas:rs},e);assert.equal(r.status,502);assert.equal(await e.LIMITE.get("cod:"+digest(E)),null);
 reply={itens:rs.map(r=>({id:r.id,resposta:"simulada"}))};
 r=await call({codigo:E,respostas:rs},e);assert.equal(r.status,200);assert.equal((await r.json()).restam,1);
 r=await call({codigo:E,respostas:rs},e);assert.equal(r.status,200);assert.equal((await r.json()).restam,0);
 assert.equal((await call({codigo:E,respostas:rs},e)).status,403);
});
test("Completo generation / correction with document and independent generation cap",async()=>{
 const e=env();reply={perguntas:Array.from({length:15},(_,i)=>({q:"Questão "+i,b:"met",n:2,d:"Dica"})),busca:"teste ficticio"};
 assert.equal((await call({acao:"gerar",codigo:E,doc},e)).status,403);
 assert.equal((await call({acao:"gerar",codigo:C,doc:"curto"},e)).status,400);
 for(let i=0;i<3;i++){const r=await call({acao:"gerar",codigo:C,doc},e);assert.equal(r.status,200);assert.equal((await r.json()).perguntas.length,15);}
 assert.equal((await call({acao:"gerar",codigo:C,doc},e)).status,429);
 reply={itens:rs.map(r=>({id:r.id,resposta:"simulada"}))};
 assert.equal((await call({codigo:C,respostas:rs,doc:"curto"},e)).status,400);
 let r=await call({codigo:C,respostas:rs,doc},e);assert.equal(r.status,200);assert.equal((await r.json()).restam,0);
 assert.equal((await call({codigo:C,respostas:rs,doc},e)).status,403);
});
test("OpenAlex Completo requires own entitlement, not Anthropic config",async()=>{
 const e=env();delete e.ANTHROPIC_API_KEY;
 assert.equal((await call({acao:"openalex",codigo:E,busca:"teste"},e)).status,403);
 const r=await call({acao:"openalex",codigo:C,busca:"teste"},e);
 assert.equal(r.status,200);assert.equal((await r.json()).busca,"teste");
});
