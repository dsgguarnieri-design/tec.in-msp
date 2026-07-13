import React from "react";
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";

const customIcon = L.divIcon({
  html: '<div style="width:14px;height:14px;background:#E64729;border-radius:50%;border:2px solid white;box-shadow:0 0 6px rgba(0,0,0,0.4)"></div>',
  className: "",
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

export default function AssetGeoMap({ assets }) {
  const geoAssets = assets.filter(a => a.geo_lat != null && a.geo_lng != null);

  if (geoAssets.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-border p-4">
        <h3 className="text-sm font-heading font-bold text-foreground/60 uppercase tracking-wider mb-4">Geo-localização de Ativos</h3>
        <p className="text-sm text-foreground/40 text-center py-12">Nenhum ativo com localização disponível.</p>
      </div>
    );
  }

  const avgLat = geoAssets.reduce((s, a) => s + a.geo_lat, 0) / geoAssets.length;
  const avgLng = geoAssets.reduce((s, a) => s + a.geo_lng, 0) / geoAssets.length;

  return (
    <div className="bg-white rounded-xl border border-border p-4">
      <h3 className="text-sm font-heading font-bold text-foreground/60 uppercase tracking-wider mb-4">Geo-localização de Ativos ({geoAssets.length})</h3>
      <div className="rounded-lg overflow-hidden border border-border">
        <MapContainer center={[avgLat, avgLng]} zoom={5} style={{ height: "400px", width: "100%" }}>
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap" />
          {geoAssets.map(a => (
            <Marker key={a.id} position={[a.geo_lat, a.geo_lng]} icon={customIcon}>
              <Popup>
                <strong>{a.hostname}</strong><br />
                {a.geo_city}{a.geo_region ? ", " + a.geo_region : ""}<br />
                {a.geo_country}<br />
                IP: {a.public_ip || "—"}
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>
    </div>
  );
}