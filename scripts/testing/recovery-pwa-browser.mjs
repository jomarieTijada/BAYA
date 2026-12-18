import {spawn} from 'node:child_process';
import {mkdtempSync, rmSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Chromium exposes PWA management only to a locally started debugging-pipe client.
export function pwaBrowser() {
  const profile=mkdtempSync(path.join(os.tmpdir(),'baya-recovery-pwa-'));
  const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--remote-debugging-pipe','--no-first-run','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe'],windowsHide:true});
  let buffer='',next=0;
  const requests=new Map();
  chrome.stdio[4].on('data',chunk=>{
    buffer+=chunk.toString('utf8');
    for(let end;(end=buffer.indexOf('\0'))!==-1;){
      const msg=JSON.parse(buffer.slice(0,end));buffer=buffer.slice(end+1);
      requests.get(msg.id)?.(msg);requests.delete(msg.id);
    }
  });
  const send=(method,params={},sessionId)=>new Promise(resolve=>{
    const id=++next;requests.set(id,resolve);
    chrome.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
  });
  return {send,async close(){
    if(chrome.exitCode===null && chrome.signalCode===null){
      const closed=new Promise(resolve=>chrome.once('close',resolve));
      chrome.kill();
      await closed;
    }
    if(path.dirname(path.resolve(profile))===path.resolve(os.tmpdir()) && path.basename(profile).startsWith('baya-recovery-pwa-'))
      rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});
  }};
}
