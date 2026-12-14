(()=>{"use strict";
const selector='.profile-chat-text.toilet-paper-chat-text';
const tracked=new Set();
function add(el){if(tracked.has(el)&&el.querySelector(':scope > .wired-toilet-paper-art'))return;tracked.add(el);const art=document.createElement('span');art.className='wired-toilet-paper-art';art.setAttribute('aria-hidden','true');for(const name of ['tl','t','tr','l','c','r','bl','b','br']){const piece=document.createElement('span');piece.className=name;if(name==='t'){const core=document.createElement('i');core.className='core';piece.append(core)}art.append(piece)}el.prepend(art);el.setAttribute('data-wired-toilet-paper-ready','')}
function remove(el){tracked.delete(el);el.removeAttribute('data-wired-toilet-paper-ready');el.querySelector(':scope > .wired-toilet-paper-art')?.remove()}
function scan(el){if(el.nodeType!==1)return;if(el.matches(selector))add(el);el.querySelectorAll(selector).forEach(add)}
function start(){scan(document.body);new MutationObserver(records=>{for(const r of records){if(r.type==='attributes'){if(r.target.matches(selector))add(r.target);else if(tracked.has(r.target))remove(r.target)}else{for(const n of r.addedNodes)scan(n);if(r.target.matches?.(selector))add(r.target)}}for(const el of tracked)if(!el.isConnected||!el.matches(selector))remove(el)}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();