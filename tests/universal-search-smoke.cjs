// Run from repository root: node tests/universal-search-smoke.cjs
// Isolated controller test: no database connection and no production data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const s = fs.readFileSync('app.js','utf8');
const start=s.indexOf("function openWiredHomeSearch(){"),end=s.indexOf("function eligibleFeaturedCommunity",start);
const src=s.slice(start,end);
(async()=>{
 let handler={},hostHandler={},dialogHandler={},queued=[],calls=[],jump=[],notices=[],nextRows=[];
 const input={value:"",addEventListener:(n,h)=>handler[n]=h,focus:()=>{}};
 const host={innerHTML:"",textContent:"",querySelector:()=>null,addEventListener:(n,h)=>hostHandler[n]=h,insertAdjacentHTML:(p,h)=>host.innerHTML+=h};
 const filters=["all","messages"].map(scope=>({dataset:{wiredSearchScope:scope},setAttribute:()=>{},addEventListener:(n,h)=>handler[scope]=h}));
 const dialog={open:true,querySelector:q=>q.includes("input")?input:host,querySelectorAll:()=>filters,addEventListener:(n,h)=>dialogHandler[n]=h,close(){this.open=false;dialogHandler.close?.()}};
 const state={user:{id:"viewer"},page:"home",activeThread:null,threads:[]},log={};
 const sb={rpc:async(n,a)=>{calls.push([n,a]);return {data:nextRows,error:null}}};
 const factory=new Function("state","document","openProfileReportDialog","wiredSearchCategories","escapeHTML","sb","setTimeout","clearTimeout","loadThreads","getInbox","nav","openInboxThread","$","jumpToChatReply","toast","errorText","let inboxThreadsUserId=getInbox();"+src+";return openWiredHomeSearch;");
 const open=factory(state,{querySelector:()=>null},()=>dialog,[["all","All"],["messages","Messages"]],v=>String(v).replace(/</g,"&lt;"),sb,fn=>{queued.push(fn);return queued.length},()=>{},async()=>{state.threads=[{id:"thread"}]},()=>"viewer",page=>{state.page=page},async id=>{state.activeThread=id},()=>log,async(l,id)=>jump.push(id),m=>notices.push(m),e=>e.message);
 open();handler.messages();input.value="x";handler.input();await queued.pop()();
 assert.equal(calls.length,0);assert.match(host.textContent,/2–100/);
 input.value="needle";handler.input();nextRows=Array.from({length:26},(_,i)=>({id:100-i,thread_id:"thread",username:"Member",thread_title:"Chat",created_at:"2026-12-12",preview:"<needle>"}));
 await queued.pop()();await Promise.resolve();
 assert.match(host.innerHTML,/Load More Messages/);assert.match(host.innerHTML,/&lt;needle>/);
 assert.equal((host.innerHTML.match(/data-wired-search-result=/g)||[]).length,25);
 const more={disabled:false};nextRows=[{id:75,thread_id:"thread",username:"Member",thread_title:"Chat",created_at:"2026-12-12",preview:"needle"}];
 await hostHandler.click({target:{closest:q=>q==="[data-wired-message-more]"?more:null}});await Promise.resolve();
 assert.equal(calls.at(-1)[1].p_before,76);assert.equal((host.innerHTML.match(/data-wired-search-result=/g)||[]).length,26);
 const button={dataset:{wiredSearchResult:"0"},disabled:false,isConnected:true};
 const click=()=>hostHandler.click({target:{closest:q=>q==="[data-wired-search-result]"?button:null}});
 nextRows=[];await click();assert.equal(dialog.open,true);assert.equal(jump.length,0);assert.match(notices.at(-1),/no longer available/);
 nextRows=[{id:100,thread_id:"thread"}];await click();
 assert.equal(dialog.open,false);assert.equal(jump[0],"100");assert.equal(calls.at(-1)[1].p_before,"101");
 console.log("Universal message search mock checks passed.");
})().catch(error=>{console.error(error);process.exitCode=1;});
