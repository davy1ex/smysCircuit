import type { CSSProperties } from 'react';
export type IconName = 'scope'|'source'|'model'|'viewer'|'layers'|'sliders'|'terminal'|'settings'|'inspect'|'play'|'stop'|'save'|'plus'|'chevron'|'search'|'close'|'expand'|'check'|'copy'|'download'|'wire'|'activity'|'panel'|'trash'|'cube'|'folder'|'book'|'history'|'more'|'minus'|'fit'|'shield'|'database'|'info';
const paths: Record<IconName, React.ReactNode> = {
  shield:<><path d="M12 3 4.5 6v5.5c0 4.4 3.2 7.6 7.5 9.5 4.3-1.9 7.5-5.1 7.5-9.5V6L12 3Z"/><path d="m9 12 2 2 4-4"/></>,
  database:<><ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/></>,
  info:<><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9h.01"/></>,
  cube:<><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Zm-8 4.5 8 4.5 8-4.5M12 12v9"/></>,
  folder:<path d="M3 7V5h7l2 3h9v12H3z"/>,
  book:<><path d="M4 5c4-1 6 0 8 2 2-2 4-3 8-2v14c-4-1-6 0-8 2-2-2-4-3-8-2zM12 7v14"/></>,
  history:<><path d="M3 12a9 9 0 1 1 3 7M3 6v6h6m3-5v5l3 2"/></>,
  more:<><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,
  minus:<path d="M5 12h14"/>,
  fit:<><path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/><rect x="9" y="9" width="6" height="6" rx="1"/></>,
  scope:<><rect x="2.5" y="3.5" width="19" height="17" rx="4"/><path d="M5.5 12h3l2-5 3.5 10 2.2-5h2.3"/></>,
  source:<><path d="M4 6h16M4 12h11M4 18h14"/><circle cx="19" cy="12" r="1.5"/></>,
  model:<><rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M9 3v3m6-3v3M9 18v3m6-3v3M3 9h3m-3 6h3m12-6h3m-3 6h3"/></>,
  viewer:<><rect x="3" y="4" width="18" height="15" rx="2"/><path d="M7 9h10M7 12h7m-7 3h4m-1 7h4"/></>,
  layers:<><path d="m3 8 9-5 9 5-9 5-9-5Zm0 4 9 5 9-5M3 16l9 5 9-5"/></>,
  sliders:<><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/></>,
  terminal:<><rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3m6 0h4"/></>,
  settings:<><circle cx="12" cy="12" r="3"/><path d="m10 3-.8 2.2-2 .9-2.2-.8-2 3.4 1.8 1.7v2.3L3 14.5l2 3.4 2.2-.8 2 .9L10 21h4l.8-3 2-.9 2.2.8 2-3.4-1.8-1.8v-2.3L21 8.7l-2-3.4-2.2.8-2-.9L14 3z"/></>,
  inspect:<><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5M8 10.5h5m-2.5-2.5v5"/></>,
  play:<path d="m8 5 12 7-12 7z" fill="currentColor" stroke="none"/>,
  stop:<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>,
  save:<><path d="M4 4h14l2 2v14H4z"/><path d="M8 4v6h8V4M8 20v-7h8v7"/></>,
  plus:<path d="M12 5v14M5 12h14"/>, chevron:<path d="m6 9 6 6 6-6"/>,
  search:<><circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/></>,
  close:<path d="m6 6 12 12M18 6 6 18"/>, expand:<><path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/></>,
  check:<path d="m5 12 4 4L19 6"/>, copy:<><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/></>,
  download:<><path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/></>,
  wire:<><circle cx="5" cy="17" r="2"/><circle cx="19" cy="7" r="2"/><path d="M7 17h3c6 0 1-10 7-10"/></>,
  activity:<path d="M2 12h5l3-7 4 14 3-7h5"/>,
  panel:<><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/></>,
  trash:<><path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 10v7m4-7v7"/></>
};
export function Icon({name,size=18,style}:{name:IconName;size?:number;style?:CSSProperties}) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={style}>{paths[name]}</svg>;
}
