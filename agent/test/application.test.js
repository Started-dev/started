import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {sessions} from '../src/sessions.js';
import {lineDiff} from '../src/diff.js';
import {openAIStream,anthropicStream} from '../src/stream.js';
import {runAgent} from '../src/agent.js';
import {provider} from '../src/providers.js';
import {workspace} from '../src/tools.js';
const stream=chunks=>new ReadableStream({start(c){for(const x of chunks)c.enqueue(new TextEncoder().encode(x));c.close();}});
const frame=obj=>'data: '+JSON.stringify(obj)+'\r\n\r\n';
test('OpenAI stream reconstructs split text and tool arguments',async()=>{
 const raw=frame({choices:[{delta:{content:'Hello ',tool_calls:[{index:0,id:'call_1',function:{name:'read_file',arguments:'{"pa'}}]}}]})+
 frame({choices:[{delta:{content:'world',tool_calls:[{index:0,function:{arguments:'th":"x"}'}}]},finish_reason:'tool_calls'}]})+'data: [DONE]\r\n\r\n';
 const deltas=[];const r=await openAIStream(stream([raw.slice(0,17),raw.slice(17,55),raw.slice(55)]),{onDelta:x=>deltas.push(x)});
 assert.equal(r.content,'Hello world');assert.equal(deltas.join(''),r.content);assert.deepEqual(JSON.parse(r.tool_calls[0].function.arguments),{path:'x'});
});
test('Anthropic stream reconstructs tool use blocks',async()=>{
 const raw=frame({type:'content_block_start',index:0,content_block:{type:'tool_use',id:'t1',name:'read_file',input:{}}})+frame({type:'content_block_delta',index:0,delta:{type:'input_json_delta',partial_json:'{"path":'}})+frame({type:'content_block_delta',index:0,delta:{type:'input_json_delta',partial_json:'"x"}'}})+frame({type:'content_block_delta',index:1,delta:{type:'text_delta',text:'Checking'}})+frame({type:'message_delta',delta:{stop_reason:'tool_use'}})+frame({type:'message_stop'});
 const r=await anthropicStream(stream([raw]));assert.equal(r.content,'Checking');assert.deepEqual(JSON.parse(r.tool_calls[0].function.arguments),{path:'x'});
});
test('incomplete streams are rejected, not executed',async()=>{
 await assert.rejects(openAIStream(stream([frame({choices:[{delta:{content:'partial'}}]})])),/before completion/);
 await assert.rejects(anthropicStream(stream([frame({type:'message_delta',delta:{stop_reason:'max_tokens'}})])),/Incomplete/);
});
test('HTTP streaming adapter emits deltas and handles completed SSE',async t=>{
 const server=http.createServer(async(req,res)=>{let input='';for await(const c of req)input+=c;assert.equal(JSON.parse(input).stream,true);res.writeHead(200,{'content-type':'text/event-stream'});res.write(frame({choices:[{delta:{content:'hello'}}]}));res.end(frame({choices:[{delta:{},finish_reason:'stop'}]})+'data: [DONE]\n\n');});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());const p=provider({kind:'ollama',model:'test',baseURL:'http://127.0.0.1:'+server.address().port+'/v1'});
 const deltas=[];const r=await p.complete([{role:'user',content:'hello'}],[],{stream:true,onDelta:x=>deltas.push(x)});assert.equal(r.content,'hello');assert.deepEqual(deltas,['hello']);
});
test('session storage persists text only, bounds history and rejects traversal',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'started-sessions-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));const store=sessions(dir);const s=await store.create('/test');
 s.history=[{role:'user',content:'task'},{role:'tool',content:'private result'},{role:'assistant',content:'done'}];s.apiKey='secret';await store.save(s);
 const reloaded=await store.load(s.id);assert.equal(reloaded.history.length,2);assert.equal(reloaded.apiKey,undefined);assert.equal((await store.list())[0].id,s.id);await assert.rejects(store.load('../bad'));await store.remove(s.id);assert.equal((await store.list()).length,0);
});
test('line diff shows additions and removals without changing originals',()=>{
 assert.deepEqual(lineDiff('a\nb','a\nc'),[{kind:'same',text:'a'},{kind:'remove',text:'b'},{kind:'add',text:'c'}]);
 assert.deepEqual(lineDiff(null,'new'),[{kind:'add',text:'new'}]);
});
test('agent uses history, streams text, and respects cancellation',async()=>{
 const events=[];const p={complete:async(messages,_tools,options)=>{assert.equal(messages[1].content,'earlier');options.onDelta('done');return {role:'assistant',content:'done'};}};
 const r=await runAgent({provider:p,task:'new',execute:async()=>{},history:[{role:'user',content:'earlier'}],stream:true,onEvent:e=>events.push(e)});assert.equal(r.text,'done');assert.equal(events[0].type,'delta');
 const controller=new AbortController();controller.abort();await assert.rejects(runAgent({provider:p,task:'x',execute:async()=>{},signal:controller.signal}),{name:'AbortError'});
});
test('approved write preview receives exact previous and proposed contents',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'started-preview-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));await fs.writeFile(path.join(dir,'x.txt'),'old');let preview;
 const execute=await workspace(dir,{write:true,approve:async a=>{preview=a;return false;}});
 await assert.rejects(execute('write_file',{path:'x.txt',content:'new'}),/declined/);assert.equal(preview.before,'old');assert.equal(preview.after,'new');assert.equal(await fs.readFile(path.join(dir,'x.txt'),'utf8'),'old');
});
