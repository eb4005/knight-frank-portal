"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";

/**
 * Property location: a Leaflet map with a crimson pin on a colour base map
 * (standard OpenStreetMap tiles, in colour). It replaces the old
 * OpenStreetMap iframe, which often showed blank tiles. Zoom depends on how
 * exact the location is, so a town-level pin isn't shown at street level.
 * Scroll-wheel zoom is off so the page scrolls normally.
 */
export function LocationMap({
  lat,
  lng,
  label,
  precision,
  className = "h-80",
}: {
  lat: number;
  lng: number;
  label: string;
  precision: "postcode" | "street" | "town" | "sample";
  /** Height of the map (Tailwind classes). */
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let map: import("leaflet").Map | null = null;
    let cancelled = false;

    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled) return;
      const zoom = precision === "postcode" || precision === "street" ? 15 : 13;
      map = L.map(el, { scrollWheelZoom: false, zoomControl: true, attributionControl: true }).setView([lat, lng], zoom);
      // Esri World Street Map: colour, with English place names from world zoom down
      // (no key needed for a prototype; production needs an Esri/ArcGIS licence).
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
        maxZoom: 18,
        className: "kf-map-tiles", // styled in globals.css
        attribution: "Tiles &copy; Esri, HERE, Garmin, USGS, &copy; OpenStreetMap contributors",
      }).addTo(map);
      // A drawn pin (no image files), in brand crimson.
      const icon = L.divIcon({
        className: "",
        html: '<span style="display:block;width:18px;height:18px;border-radius:9999px;background:#d0103a;border:3px solid #fff;box-shadow:0 0 0 6px rgba(208,16,58,.25),0 2px 6px rgba(0,0,0,.35)"></span>',
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });
      L.marker([lat, lng], { icon, title: label, keyboard: false }).addTo(map);
      if (precision === "town" || precision === "sample") {
        // An area, not a building: show a soft circle instead of implying an exact address.
        L.circle([lat, lng], { radius: 900, color: "#d0103a", weight: 1, fillOpacity: 0.06 }).addTo(map);
      }
    })();

    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [lat, lng, label, precision]);

  return <div ref={ref} role="img" aria-label={`Map: ${label}`} className={`relative z-0 w-full bg-warm ${className}`} />;
}
