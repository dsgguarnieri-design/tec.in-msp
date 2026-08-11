import React, { useMemo } from "react";
import { MapContainer, TileLayer, Marker, Popup, CircleMarker } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { MapPin, AlertCircle } from "lucide-react";

const customIcon = L.divIcon({
  html: '<div style="width:10px;height:10px;background:#E64729;border-radius:50%;border:2px solid white;box-shadow:0 0 4px rgba(0,0,0,0.5)"></div>',
  className: "",
  iconSize: [10, 10],
  iconAnchor: [5, 5],
});

export default function AssetGeoMap({ assets }) {
  const geoAssets = useMemo(() => assets.filter(a => a.geo_lat != null && a.geo_lng != null), [assets]);
  const withoutGeo = assets.length - geoAssets.length;

  const byCity = useMemo(() => {
    const map = {};
    geoAssets.forEach(a => {
      const key = `${a.geo_city || "—"}, ${a.geo_region || "—"}`;
      if (!map[key]) map[key] = { city: key, count: 0, assets: [] };
      map[key].count++;
      map[key].assets.push(a);
    });
    return Object.values(map).sort((a, b) => b.count - a.count);
  }, [geoAssets]);

  if (geoAssets.length === 0) {
    return (
      <div className="bg-card rounded-xl border border-border p-4">
        <h3 className="text-sm font-heading font-bold text-foreground/60 uppercase tracking-wider mb-3">Geo-localização</h3>
        <div className="flex items-center gap-2 text-foreground/40 text-sm py-6">
          <AlertCircle className="w-4 h-4 shrink-0" />
          Nenhum ativo com localização detectada. O agente coleta a geolocalização via IP público ao registrar o ativo.
        </div>
      </div>
    );
  }

  const avgLat = geoAssets.reduce((s, a) => s + a.geo_lat, 0) / geoAssets.length;
  const avgLng = geoAssets.reduce((s, a) => s + a.geo_lng, 0) / geoAssets.length;

  return (
    <div className="bg-card rounded-xl border border-border p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-primary" />
          <h3 className="text-sm font-heading font-bold text-foreground/60 uppercase tracking-wider">Geo-localização</h3>
        </div>
        <span className="text-xs text-foreground/50">
          <span className="font-semibold text-foreground/70 font-mono-tech">{geoAssets.length}</span> localizados
          {withoutGeo > 0 && <span className="text-foreground/40"> · {withoutGeo} sem localização</span>}
        </span>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-lg overflow-hidden border border-border" style={{ height: "200px" }}>
          <MapContainer center={[avgLat, avgLng]} zoom={4} style={{ height: "100%", width: "100%" }} scrollWheelZoom={false}>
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
        <div className="space-y-1.5 overflow-y-auto max-h-[200px] pr-1">
          {byCity.map(loc => (
            <div key={loc.city} className="flex items-center justify-between py-1.5 px-2 rounded-md hover:bg-secondary/30">
              <div className="flex items-center gap-2 min-w-0">
                <MapPin className="w-3 h-3 text-foreground/40 shrink-0" />
                <span className="text-sm text-foreground/70 truncate">{loc.city}</span>
              </div>
              <span className="text-xs font-mono-tech font-semibold text-foreground/60 shrink-0 ml-2">{loc.count} {loc.count === 1 ? "ativo" : "ativos"}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}