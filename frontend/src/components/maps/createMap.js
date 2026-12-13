import { radius } from '../../lib/pickups.mjs';

const tiles = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const credit = '© <a href="https://openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const routeBlue = '#095cc0';
const xy = p => [p.lng, p.lat];
const yx = p => [p.lat, p.lng];
const duration = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 400;

function zone(site) {
  const coordinates = Array.from({ length: 64 }, (_, i) => [
    site.lng + Math.cos(i * Math.PI / 32) * radius / 104300,
    site.lat + Math.sin(i * Math.PI / 32) * radius / 111200,
  ]);
  coordinates.push(coordinates[0]);
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [coordinates] } };
}

function stop(site, select) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'mapStop';
  button.textContent = site.id;
  button.title = site.label;
  button.setAttribute('aria-label', site.label);
  button.onclick = e => {
    e.stopPropagation();
    select(site);
  };
  return button;
}

function observe(container, resize, destroy) {
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  return () => { observer.disconnect(); destroy(); };
}

export async function createMap(container, sites, current, select, drop, tileError, signal) {
  let lib;
  try {
    lib = await import('maplibre-gl');
  } catch {
    return rasterMap(...arguments);
  }
  if (signal.aborted) return;
  let map;
  try {
    map = new lib.Map({
      container, center: xy(current()), zoom: 15.4, maxZoom: 19, minZoom: 12,
      maxBounds: [[85.74, 20.28], [85.9, 20.43]],
      dragRotate: false, pitchWithRotate: false,
      style: {
        version: 8,
        sources: {
          zones: { type:'geojson', data:{ type:'FeatureCollection', features:sites.map(zone) } },
          osm: { type:'raster', tiles:[tiles], tileSize:256, maxzoom:19, attribution:credit },
        },
        layers: [
          { id:'kiit', source:'osm', type:'raster' },
          { id:'areas', source:'zones', type:'fill', paint:{'fill-color':routeBlue, 'fill-opacity':0.12} },
          { id:'edges', source:'zones', type:'line',
            paint:{'line-color':routeBlue, 'line-width':1.5, 'line-opacity':0.7, 'line-dasharray':[3,2]} },
        ],
      },
    });
  } catch {
    container.replaceChildren();
    container.classList.remove('maplibregl-map');
    return rasterMap(...arguments);
  }
  map.addControl(new lib.NavigationControl({showCompass:false}));
  map.on('error', tileError);
  const bounds = new lib.LngLatBounds();
  for (const site of sites) {
    bounds.extend(xy(site));
    new lib.Marker({element:stop(site, select)}).setLngLat(xy(site)).addTo(map);
  }
  const marker = new lib.Marker({color:'#075792',draggable:true,scale:0.94,offset:[0,-14]})
    .setLngLat(xy(current())).addTo(map);
  marker.getElement().classList.add('pickupPin');
  marker.on('dragend', () => drop(marker.getLngLat()));
  map.on('click', e => {
    if (!e.originalEvent.target.closest('.mapStop,.pickupPin')) drop(e.lngLat);
  });
  return {
    center(p) {
      marker.setLngLat(xy(p));
      map.easeTo({center:xy(p), zoom:Math.max(15.4,map.getZoom()), duration:duration()});
    },
    fit: () => map.fitBounds(bounds,{padding:50,duration:duration(),linear:true}),
    destroy: observe(container, () => map.resize(), () => map.remove()),
  };
}

// Browsers without WebGL still get the same selectable zones and movable pin.
async function rasterMap(container, sites, current, select, drop, tileError, signal) {
  const L = await import('leaflet');
  if (signal.aborted) return;
  const map = L.map(container, {
    center:yx(current()), zoom:16, minZoom:12, maxZoom:19,
    maxBounds:[[20.28,85.74],[20.43,85.9]], zoomAnimation:!!duration(),
  });
  L.tileLayer(tiles,{attribution:credit,maxZoom:19}).on('tileerror',tileError).addTo(map);
  for (const site of sites) {
    L.polygon(zone(site).geometry.coordinates[0].map(([x,y]) => [y,x]),
      {color:routeBlue,weight:1.5,dashArray:'5 4',fillOpacity:0.12,interactive:false}).addTo(map);
    const icon = L.divIcon({className:'stopHolder',html:stop(site,select),iconSize:[36,30]});
    L.marker(yx(site),{icon,keyboard:false}).addTo(map);
  }
  const icon = L.divIcon({className:'rasterPin',iconSize:[27,34],iconAnchor:[14,49]});
  const marker = L.marker(yx(current()),{draggable:true, icon, zIndexOffset:500}).addTo(map);
  marker.on('dragend', () => drop(marker.getLatLng()));
  map.on('click', e => drop(e.latlng));
  return {
    center(p) {
      marker.setLatLng(yx(p));
      map.setView(yx(p),Math.max(16,map.getZoom()),{animate:!!duration()});
    },
    fit: () => map.fitBounds(sites.map(yx),{padding:[42,42],animate:!!duration()}),
    destroy: observe(container, () => map.invalidateSize(), () => map.remove()),
  };
}
