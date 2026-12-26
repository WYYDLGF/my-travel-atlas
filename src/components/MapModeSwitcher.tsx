import type { MapMode } from '../types/atlas'
import { Icon } from './Icon'
export function MapModeSwitcher({mode,onChange}:{mode:MapMode;onChange:(m:MapMode)=>void}) {
 return <div className="mode-switch" role="group" aria-label="Map projection">{(['globe','map'] as const).map(m=><button key={m} type="button" aria-pressed={mode===m} className={mode===m?'active':''} onClick={()=>onChange(m)}><Icon name={m} size={17}/>{m==='globe'?'Globe':'Map'}</button>)}</div>
}
