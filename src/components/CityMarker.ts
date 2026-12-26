import { Marker } from 'maplibre-gl'
import type { City } from '../types/atlas'
export function createCityMarker(city:City,onSelect:(c:City)=>void) {
 const el=document.createElement('button')
 el.type='button';el.className='city-marker';el.title=city.name;el.setAttribute('aria-label','View '+city.name)
 const dot=document.createElement('span');dot.className='marker-dot';el.appendChild(dot)
 const label=document.createElement('span');label.className='marker-label';label.textContent=city.name;el.appendChild(label)
 el.dataset.featured='false'
 el.addEventListener('click',e=>{e.stopPropagation();onSelect(city)})
 return new Marker({element:el,anchor:'center',opacityWhenCovered:'0'}).setLngLat(city.coordinates)
}
