/** Stream binary assets with progress and a timeout for stalled connections. */
export async function download(url,onProgress,expected=0){
 const controller=new AbortController();let timer;
 const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>controller.abort(),45000);};
 try{arm();const response=await fetch(url,{signal:controller.signal});if(!response.ok)throw new Error(`资源加载失败 (${response.status})，请重试`);
 const total=expected||Number(response.headers.get('content-length'))||0;
 if(!response.body){const b=await response.arrayBuffer();onProgress(b.byteLength,total);return b;}
 const reader=response.body.getReader(),chunks=[];let size=0;
 while(true){const {done,value}=await reader.read();if(done)break;arm();chunks.push(value);size+=value.length;onProgress(size,total);}
 const result=new Uint8Array(size);let offset=0;for(const c of chunks){result.set(c,offset);offset+=c.length;}return result.buffer;
 }catch(e){if(e.name==='AbortError')throw new Error('下载超时，请检查网络后重试');throw e;}finally{clearTimeout(timer);}
}
