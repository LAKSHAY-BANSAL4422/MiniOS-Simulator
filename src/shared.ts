export function esc(value:unknown):string {
  return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c] as string));
}
export async function api<T>(id:string,input:string):Promise<T>{
  const response=await fetch('/api/'+encodeURIComponent(id),{method:'POST',headers:{'Content-Type':'text/plain; charset=utf-8'},body:input});
  const data=await response.json();
  if(!response.ok || data.error) throw Error(data.error || 'Simulation failed');
  return data as T;
}
