import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useMemo } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';

const pinFor = (Icon, urgent) =>
  L.divIcon({
    className: '',
    html: `<span class="pin${urgent ? ' is-alert' : ''}" style="width:36px;height:36px">${renderToStaticMarkup(<Icon size={18} aria-hidden="true" />)}</span>`,
    iconSize: [36, 36],
    iconAnchor: [18, 42],
    popupAnchor: [0, -40],
  });

function Tiles() {
  const map = useMap();
  useEffect(() => {
    map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
  }, [map]);
  return (
    <TileLayer
      url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      maxZoom={19}
    />
  );
}

/** Marks several places. Each item: { id, lat, lng, icon, urgent, label, content } */
export function PlacesMap({ centre, places }) {
  return (
    <div className="map is-tall">
      <MapContainer center={[centre.lat, centre.lng]} zoom={14} scrollWheelZoom={false}>
        <Tiles />
        {places.map((place) => (
          <Marker key={place.id} position={[place.lat, place.lng]} icon={pinFor(place.icon, place.urgent)} title={place.label} alt={place.label}>
            <Popup>{place.content}</Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}

function OnTap({ onPick }) {
  useMapEvents({ click: ({ latlng }) => onPick({ lat: latlng.lat, lng: latlng.lng }) });
  return null;
}

function Follow({ place }) {
  const map = useMap();
  useEffect(() => {
    map.setView([place.lat, place.lng]);
  }, [map, place.lat, place.lng]);
  return null;
}

/** Lets someone choose one place by tapping. */
export function PlacePicker({ value, icon, label, onPick }) {
  const pin = useMemo(() => pinFor(icon, false), [icon]);
  return (
    <div className="map">
      <MapContainer center={[value.lat, value.lng]} zoom={15} scrollWheelZoom={false}>
        <Tiles />
        <OnTap onPick={onPick} />
        <Follow place={value} />
        <Marker position={[value.lat, value.lng]} icon={pin} title={label} alt={label} />
      </MapContainer>
    </div>
  );
}
