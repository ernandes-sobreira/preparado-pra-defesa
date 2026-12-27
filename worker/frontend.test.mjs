import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import {test} from "node:test";
const path=process.argv[2] || new URL("../index.html", import.meta.url);
const source=readFileSync(path,"utf8").match(/<script>([\s\S]*?)<\/script>/)[1];
const dom=new Map(), local=new Map(), remote=new Map(), actions=[];
const fakeNode=id=>{if(!dom.has(id))dom.set(id,{id,style:{},innerHTML:"",textContent:"",value:"",addEventListener(){}});return dom.get(id)};
const doc={getElementById:fakeNode,addEventListener(){},createElement:()=>({}),head:{appendChild(s){queueMicrotask(()=>s.onload())}}};
let onAuth=()=>{};let allowImport=false;
const db={collection(name){assert.equal(name,"pb_users");return {doc(uid){if(!remote.has(uid)) remote.set(uid,new Map());const data=remote.get(uid);return {collection(){return {
  get:async()=>({forEach:f=>data.forEach((v,k)=>f({id:k,data:()=>structuredClone(v)}))}),
  doc(id){return {set:async(v)=>{actions.push([uid,"set",id]);data.set(id,structuredClone(v));},delete:async()=>{actions.push([uid,"delete",id]);data.delete(id)}}}
}}}}}}};
const auth={onAuthStateChanged(f){onAuth=f},signOut(){return onAuth(null)}};
const context=vm.createContext({document:doc,window:{scrollTo(){}},localStorage:{getItem:k=>local.get(k)||null,setItem:(k,v)=>local.set(k,v)},console,confirm:()=>allowImport,prompt:()=>null,alert(){},setTimeout:()=>1,clearTimeout(){},firebase:{initializeApp(){},auth:()=>auth,firestore:()=>db},fetch(){throw Error("No network allowed in test")},Date, structuredClone});
vm.runInContext(source,context);
const run=s=>vm.runInContext(s,context);
await new Promise(r=>setImmediate(r));
test("initial plans and original prices, rounds, export",()=>{
 assert.match(fakeNode("app").innerHTML,/R\$ 9,99/);assert.match(fakeNode("app").innerHTML,/R\$ 29,99/);
 run('cur().plano="essencial"; cur().nivel="d"; cur().titulo="Teste fictício"; rodadaBanco(); ir("responder")');
 assert.equal(run("rodQs().length"),15);assert.equal(run("new Set(rodQs().map(q=>q.id)).size"),15);
 run('cur().r[rodQs()[0].id]="Resposta sintética"; persist();');
 assert.match(run("montaTxt()"),/Resposta sintética/);
});
test("two Google accounts isolate locally, no silent import or cross-account cloud write",async()=>{
 const uidA={uid:"TEST-A",displayName:"A"},uidB={uid:"TEST-B",displayName:"B"};
 await onAuth(uidA);
 assert.equal(run("Object.values(S.arg).some(a=>a.titulo==='Teste fictício')"),false);
 run('cur().titulo="A fictício";cur().plano="essencial";cur().r.q1="A resposta";cur().doc={nome:"A.docx",texto:"A texto privado"};persist();');
 await run("syncCloud()");
 assert.ok([...remote.get("TEST-A").values()].some(a=>a.titulo==="A fictício"));
 assert.ok([...remote.get("TEST-A").values()].every(a=>!a.doc||!a.doc.texto));
 await onAuth(null);
 assert.equal(run("cur().titulo"),"Teste fictício");
 await onAuth(uidB);
 assert.equal(run("Object.values(S.arg).some(a=>a.titulo==='A fictício')"),false);
 assert.ok(!actions.some(a=>a[0]==="TEST-B"));
 await onAuth(uidA);
 assert.equal(run("Object.values(S.arg).some(a=>a.titulo==='A fictício')"),true);
});
