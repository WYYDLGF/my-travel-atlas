import type { CSSProperties } from 'react'
export type IconName = 'compass'|'search'|'globe'|'map'|'layers'|'plus'|'minus'|'expand'|'locate'|'settings'|'arrow'|'pin'|'close'|'book'|'camera'|'chevron'
const paths: Record<IconName, React.ReactNode> = {
 compass:<><circle cx="12" cy="12" r="9"/><path d="m15.8 8.2-2.1 5.5-5.5 2.1 2.1-5.5z"/></>,
 search:<><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,
 globe:<><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18M5 7h14M5 17h14"/></>,
 map:<><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15"/></>,
 layers:<><path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/></>,
 plus:<path d="M12 5v14M5 12h14"/>, minus:<path d="M5 12h14"/>,
 expand:<path d="M9 3H3v6M15 3h6v6M3 15v6h6M21 15v6h-6"/>,
 locate:<><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></>,
 settings:<><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="currentColor"/><circle cx="15" cy="17" r="2" fill="currentColor"/></>,
 arrow:<path d="M4 12h15m-6-6 6 6-6 6"/>,
 pin:<><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z"/><circle cx="12" cy="10" r="2"/></>,
 close:<path d="m6 6 12 12M18 6 6 18"/>,
 book:<><path d="M4 5c4-1 6 0 8 2 2-2 4-3 8-2v14c-4-1-6 0-8 2-2-2-4-3-8-2zM12 7v14"/></>,
 camera:<><path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/></>,
 chevron:<path d="m6 9 6 6 6-6"/>
}
export function Icon({name,size=20,style}:{name:IconName;size?:number;style?:CSSProperties}) {
 return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" style={style}>{paths[name]}</svg>
}
