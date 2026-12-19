// SSE framing is independent of HTTP chunks and tolerates CRLF and comments.
export async function* sse(body,signal){
 if(!body)throw Error('Missing response body.');
 const reader=body.getReader(), decoder=new TextDecoder();let buffer='',data=[],size=0;
 try{
  while(true){
   signal?.throwIfAborted();const {done,value}=await reader.read();
   buffer+=decoder.decode(value,{stream:!done});
   if(buffer.length>2_000_000)throw Error('SSE line too large.');
   let i;
   while((i=buffer.indexOf('\n'))!==-1){
    const line=buffer.slice(0,i).replace(/\r$/,'');buffer=buffer.slice(i+1);
    if(!line){if(data.length)yield data.join('\n');data=[];size=0;}
    else if(line.startsWith('data:')){const s=line.slice(5).replace(/^ /,'');size+=s.length;if(size>2_000_000)throw Error('SSE event too large.');data.push(s);}
   }
   if(done){if(buffer.startsWith('data:'))data.push(buffer.slice(5).replace(/^ /,'').replace(/\r$/,''));if(data.length)yield data.join('\n');break;}
  }
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
const append=(old,part='')=>{if(typeof part!=='string')throw Error('Invalid stream delta.');const s=old+part;if(s.length>1_000_000)throw Error('Stream output too large.');return s;};
export async function openAIStream(body,{signal,onDelta=()=>{}}={}){
 let content='',finished=false;const calls=new Map();
 for await(const raw of sse(body,signal)){
  if(raw==='[DONE]'){finished=true;break;}
  const e=JSON.parse(raw);if(e.error)throw Error('Provider returned a streaming error.');
  const c=e.choices?.[0];if(!c)continue;
  if(c.finish_reason){if(!['stop','tool_calls','function_call'].includes(c.finish_reason))throw Error('Incomplete model output: '+c.finish_reason);finished=true;}
  const d=c.delta||{};
  if(d.content){content=append(content,d.content);onDelta(d.content);}
  for(const t of d.tool_calls||[]){
   if(!Number.isInteger(t.index)||t.index<0||t.index>=16)throw Error('Invalid tool call index.');
   const item=calls.get(t.index)||{id:'',type:'function',function:{name:'',arguments:''}};
   item.id=append(item.id,t.id);item.function.name=append(item.function.name,t.function?.name);item.function.arguments=append(item.function.arguments,t.function?.arguments);calls.set(t.index,item);
  }
 }
 if(!finished)throw Error('Model stream ended before completion.');
 const tool_calls=[...calls].sort(([a],[b])=>a-b).map(([,v])=>v);
 if(tool_calls.some(c=>!c.id||!c.function.name))throw Error('Incomplete tool call.');
 return {role:'assistant',content,...(tool_calls.length?{tool_calls}:{})};
}
export async function anthropicStream(body,{signal,onDelta=()=>{}}={}){
 let content='',finished=false;const calls=new Map();
 for await(const raw of sse(body,signal)){
  const e=JSON.parse(raw);if(e.type==='error')throw Error('Provider returned a streaming error.');
  if(e.type==='content_block_start'&&e.content_block?.type==='tool_use'){
   if(!Number.isInteger(e.index)||e.index<0||calls.size>=16)throw Error('Invalid tool call index.');
   const b=e.content_block;calls.set(e.index,{id:b.id,type:'function',function:{name:b.name,arguments:''},initial:b.input||{}});
  }
  if(e.type==='content_block_delta'){
   if(e.delta?.type==='text_delta'){content=append(content,e.delta.text);onDelta(e.delta.text);}
   if(e.delta?.type==='input_json_delta'){const c=calls.get(e.index);if(!c)throw Error('Missing tool start.');c.function.arguments=append(c.function.arguments,e.delta.partial_json);}
  }
  if(e.type==='message_delta'&&e.delta?.stop_reason&&!['end_turn','tool_use','stop_sequence'].includes(e.delta.stop_reason))throw Error('Incomplete model output: '+e.delta.stop_reason);
  if(e.type==='message_stop'){finished=true;break;}
 }
 if(!finished)throw Error('Model stream ended before completion.');
 const tool_calls=[...calls].sort(([a],[b])=>a-b).map(([,c])=>({id:c.id,type:c.type,function:{name:c.function.name,arguments:c.function.arguments||JSON.stringify(c.initial)}}));
 return {role:'assistant',content,...(tool_calls.length?{tool_calls}:{})};
}
