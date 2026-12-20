const chipPins = [13,20,27,34].map(p=>'<path d="M'+p+' 3v4m0 34v4M3 '+p+'h4m34 0h4"/>').join('');
export function chip(filled=false):string {
 return '<svg aria-hidden="true" viewBox="0 0 48 48" class="chip"><g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">'+chipPins+'</g><rect x="9" y="9" width="30" height="30" rx="5" fill="'+(filled?'#383838':'#fafafa')+'" stroke="currentColor" stroke-width="2.7"/><rect x="12" y="12" width="24" height="24" rx="3" fill="'+(filled?'#151515':'#fff')+'" stroke="'+(filled?'#474747':'#ddd')+'"/><text x="24" y="29.5" text-anchor="middle" font-family="Arial,sans-serif" font-weight="800" font-size="15" fill="'+(filled?'white':'currentColor')+'">OS</text></svg>';
}
const art:Record<string,string>={
 home:'<path d="m2 12 10-9 10 9-1.6 1.7-1.4-1.2V21h-5v-6h-4v6H5v-8.5l-1.4 1.2Z"/>',
 process:'<path d="M2 7.5 12 2l10 5.5L12 13z" fill="#393b44"/><path d="m2 11.5 2-1.1 8 4.4 8-4.4 2 1.1L12 17z" fill="#5c5f6b"/><path d="m2 15.6 2-1.1 8 4.4 8-4.4 2 1.1L12 21z" fill="#747782"/>',
 bars:'<rect x="2" y="13" width="5" height="9" rx="1"/><rect x="9" y="9" width="5" height="13" rx="1" fill="#57585e"/><rect x="16" y="4" width="5" height="18" rx="1"/>',
 sync:'<g fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M3.5 10a8.5 8.5 0 0 1 15.9-2.7M20.5 14a8.5 8.5 0 0 1-16 2.7"/></g><path d="M15 9.4h6V3.3zM9 14.6H3v6.1z"/>',
 lock:'<path d="M6 9V7a6 6 0 0 1 12 0v2h1.2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4.8a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2Zm3 0h6V7a3 3 0 1 0-6 0z"/><path d="M12 13v4" stroke="white" stroke-width="2" stroke-linecap="round"/>',
 deadlock:'<path d="m10.5 3.7-8.3 15A1.5 1.5 0 0 0 3.6 21h16.8a1.5 1.5 0 0 0 1.4-2.3l-8.3-15a1.7 1.7 0 0 0-3 0Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 9v5" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/><circle cx="12" cy="17" r="1.15"/>',
 memory:'<rect x="1.5" y="5.5" width="21" height="12" rx="1.8"/><path d="M5 14V9h4v5m5 0V9h4v5" fill="none" stroke="white" stroke-width="1.4"/><path d="M4 19h2v1.5H4zm4 0h2v1.5H8zm4 0h2v1.5h-2zm4 0h2v1.5h-2z"/>',
 paging:'<ellipse cx="12" cy="5.6" rx="8.7" ry="3.8"/><path d="M3.3 7.9c3.1 3.4 14.3 3.4 17.4 0v4.2c0 4.7-17.4 4.7-17.4 0zm0 6.4c3.1 3.4 14.3 3.4 17.4 0v4c0 4.7-17.4 4.7-17.4 0z"/>',
 files:'<path d="M2 6a2 2 0 0 1 2-2h5l2 2h9a2 2 0 0 1 2 2H8a3 3 0 0 0-3 2.1L2 19z"/><path d="M7 10.5A2 2 0 0 1 9 9h12a1.3 1.3 0 0 1 1.3 1.7l-2.8 8.2a2 2 0 0 1-2 1.4H3.4z"/>',
 arrow:'<path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>'
};
export function icon(id:string){return id==='cpu'||id==='brand'?chip(id==='cpu'):'<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">'+(art[id]||art.memory)+'</svg>'}
export function orbit(){return '<div class="orbit" aria-hidden="true"><div class="orbit-grid"></div>'+[1,2,3].map(n=>'<i class="ring ring'+n+'"><b></b><em></em></i>').join('')+chip(true)+'</div>'}
