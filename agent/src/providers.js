import {openAIStream,anthropicStream} from './stream.js';
const request = async (url, headers, body, options={}) => {
  const res = await fetch(url, {method:'POST', headers:{'content-type':'application/json',...headers}, body:JSON.stringify(body),redirect:'error',signal:options.signal?AbortSignal.any([options.signal,AbortSignal.timeout(120000)]):AbortSignal.timeout(120000)});
  if (!res.ok) throw new Error('Model provider returned HTTP '+res.status);
  return options.stream&&res.headers.get('content-type')?.includes('text/event-stream')?res.body:res.json();
};
export function provider({kind='ollama',baseURL,model,apiKey}) {
  if (!model) throw new Error('Specify STARTED_MODEL or --model.');
  if (!['openai','anthropic','ollama'].includes(kind)) throw new Error('Unknown provider.');
  const base=(baseURL||({openai:'https://api.openai.com/v1',anthropic:'https://api.anthropic.com/v1',ollama:'http://127.0.0.1:11434/v1'}[kind])).replace(/\/$/,'');
  const url=new URL(base);
  if (url.protocol!=='https:' && !(url.protocol==='http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname))) throw new Error('Use HTTPS or a loopback HTTP endpoint.');
  if(url.username||url.password||url.search||url.hash) throw new Error('Use a plain provider base URL.');
  if(!apiKey && kind!=='ollama') throw new Error('Set STARTED_API_KEY (or the provider API key).');
  return {model, async complete(messages,tools,options={}){
    if(kind==='anthropic'){
      const system=messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
      const converted=[];
      for(const m of messages.filter(m=>m.role!=='system')){
        if(m.role==='tool'){
          const block={type:'tool_result',tool_use_id:m.tool_call_id,content:m.content};
          const last=converted.at(-1);
          if(last?.role==='user' && Array.isArray(last.content) && last.content.every(b=>b.type==='tool_result')) last.content.push(block);
          else converted.push({role:'user',content:[block]});
        }else if(m.role==='assistant' && m.tool_calls?.length){
          converted.push({role:'assistant',content:[...(m.content?[{type:'text',text:m.content}]:[]),...m.tool_calls.map(c=>({type:'tool_use',id:c.id,name:c.function.name,input:JSON.parse(c.function.arguments)}))]});
        }else converted.push({role:m.role,content:m.content||''});
      }
      const data=await request(base+'/messages',{'x-api-key':apiKey,'anthropic-version':'2023-06-01'},{model,system,max_tokens:4096,messages:converted,stream:!!options.stream,tools:tools.map(t=>({name:t.function.name,description:t.function.description,input_schema:t.function.parameters}))},options);
      if(data?.getReader)return anthropicStream(data,options);
      return {role:'assistant',content:(data.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('\n'),tool_calls:(data.content||[]).filter(b=>b.type==='tool_use').map(b=>({id:b.id,type:'function',function:{name:b.name,arguments:JSON.stringify(b.input)}}))};
    }
    const data=await request(base+'/chat/completions',apiKey?{authorization:'Bearer '+apiKey}:{},{model,messages,tools,stream:!!options.stream},options);
    if(data?.getReader)return openAIStream(data,options);
    const m=data.choices?.[0]?.message;
    if(!m) throw new Error('Provider returned no assistant message.');
    return {role:'assistant',content:m.content||'',...(m.tool_calls?.length?{tool_calls:m.tool_calls}:{})};
  }};
}
