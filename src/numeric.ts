export async function mount(root:HTMLElement,id:string){
  const lab=id==='disk'?await import('./disk.js'):id==='cpu'?await import('./cpu.js'):id==='memory'?await import('./memory.js'):await import('./paging.js');
  if(root.isConnected)return lab.mount(root,id);
}
