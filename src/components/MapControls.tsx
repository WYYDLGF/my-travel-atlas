import { Icon } from './Icon'
export function MapControls({zoomIn,zoomOut,reset,fit}:{zoomIn:()=>void;zoomOut:()=>void;reset:()=>void;fit:()=>void}) {
 return <div className="map-controls"><div className="zoom-controls"><button onClick={zoomIn} aria-label="Zoom in" title="Zoom in"><Icon name="plus" size={19}/></button><button onClick={zoomOut} aria-label="Zoom out" title="Zoom out"><Icon name="minus" size={19}/></button></div><button onClick={fit} aria-label="Fit visited cities" title="Fit visited cities"><Icon name="locate" size={19}/></button><button onClick={reset} aria-label="Reset to world view" title="Reset to world view"><Icon name="globe" size={19}/></button></div>
}
