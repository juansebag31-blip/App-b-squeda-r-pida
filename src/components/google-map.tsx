"use client";

import { useEffect, useRef, useState } from "react";
import type { PlaceSummary } from "@/types/places";

type LeafletModule = typeof import("leaflet");

type GoogleMapProps = {
  items: PlaceSummary[];
  selectedPlaceId?: string;
  center?: { lat: number; lng: number };
  focusVersion?: number;
  onSelect: (placeId: string) => void;
};

type ScreenPoint = {
  x: number;
  y: number;
};

const defaultCenter: [number, number] = [-31.5375, -68.5364];

export function GoogleMap({
  items,
  selectedPlaceId,
  center,
  focusVersion,
  onSelect,
}: GoogleMapProps) {
  const mapHostRef = useRef<HTMLDivElement | null>(null);
  const mapCanvasRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<LeafletModule | null>(null);
  const instanceRef = useRef<import("leaflet").Map | null>(null);
  const initialCenterRef = useRef(center);
  const baseMarkersRef = useRef<import("leaflet").CircleMarker[]>([]);
  const selectedRingRef = useRef<import("leaflet").CircleMarker | null>(null);
  const onSelectRef = useRef(onSelect);
  const selectedLocationRef = useRef<{ lat: number; lng: number } | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [selectedScreenPoint, setSelectedScreenPoint] = useState<ScreenPoint | null>(null);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (!mapCanvasRef.current || instanceRef.current) {
      return;
    }

    let cancelled = false;

    void import("leaflet").then((leaflet) => {
      if (cancelled || !mapCanvasRef.current) {
        return;
      }

      leafletRef.current = leaflet;

      const map = leaflet.map(mapCanvasRef.current, {
        zoomControl: true,
        attributionControl: true,
      });

      const initialCenter = initialCenterRef.current;
      map.setView(
        initialCenter ? [initialCenter.lat, initialCenter.lng] : defaultCenter,
        initialCenter ? 13 : 11,
      );

      leaflet
        .tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap contributors",
          maxZoom: 19,
        })
        .addTo(map);

      const updateSelectedPinPosition = () => {
        if (!selectedLocationRef.current) {
          setSelectedScreenPoint(null);
          return;
        }

        const point = map.latLngToContainerPoint([
          selectedLocationRef.current.lat,
          selectedLocationRef.current.lng,
        ]);

        setSelectedScreenPoint({
          x: point.x,
          y: point.y,
        });
      };

      map.on("move moveend zoom zoomend resize viewreset", updateSelectedPinPosition);

      instanceRef.current = map;
      setMapReady(true);

      window.requestAnimationFrame(() => {
        map.invalidateSize();
        updateSelectedPinPosition();
      });
    });

    return () => {
      cancelled = true;
      baseMarkersRef.current.forEach((marker) => marker.remove());
      baseMarkersRef.current = [];
      selectedRingRef.current?.remove();
      selectedRingRef.current = null;
      instanceRef.current?.remove();
      instanceRef.current = null;
      selectedLocationRef.current = null;
      setSelectedScreenPoint(null);
      setMapReady(false);
    };
  }, []);

  useEffect(() => {
    const map = instanceRef.current;
    const leaflet = leafletRef.current;

    if (!map || !leaflet || !mapReady) {
      return;
    }

    baseMarkersRef.current.forEach((marker) => marker.remove());
    baseMarkersRef.current = [];

    items.forEach((item) => {
      const marker = leaflet
        .circleMarker([item.latitude, item.longitude], {
          radius: item.placeId === selectedPlaceId ? 8 : 6,
          color: item.placeId === selectedPlaceId ? "#8f3410" : "#cb5d2c",
          weight: 3,
          fillColor: item.placeId === selectedPlaceId ? "#cb5d2c" : "#e88b58",
          fillOpacity: 0.95,
        })
        .addTo(map)
        .bindPopup(`<strong>${item.name}</strong><br/>${item.address}`);

      marker.on("click", () => onSelectRef.current(item.placeId));
      baseMarkersRef.current.push(marker);
    });

    if (!selectedPlaceId) {
      if (items.length > 0) {
        const bounds = leaflet.latLngBounds(
          items.map((item) => [item.latitude, item.longitude] as [number, number]),
        );
        map.fitBounds(bounds, { padding: [32, 32] });
      } else if (center) {
        map.setView([center.lat, center.lng], 13);
      }
    }
  }, [center, items, mapReady, selectedPlaceId]);

  useEffect(() => {
    const map = instanceRef.current;
    const leaflet = leafletRef.current;

    if (!map || !leaflet || !mapReady) {
      return;
    }

    selectedRingRef.current?.remove();
    selectedRingRef.current = null;

    const selected = items.find((item) => item.placeId === selectedPlaceId);

    if (!selected) {
      selectedLocationRef.current = null;
      window.requestAnimationFrame(() => {
        setSelectedScreenPoint(null);
      });
      return;
    }

    selectedLocationRef.current = {
      lat: selected.latitude,
      lng: selected.longitude,
    };

    selectedRingRef.current = leaflet
      .circleMarker([selected.latitude, selected.longitude], {
        radius: 22,
        color: "#cb5d2c",
        weight: 3,
        fillColor: "#cb5d2c",
        fillOpacity: 0.1,
      })
      .addTo(map)
      .bindTooltip(selected.name, {
        permanent: true,
        direction: "top",
        offset: [0, -18],
        className: "selectedPlaceTooltip",
      })
      .bindPopup(`<strong>${selected.name}</strong><br/>${selected.address}`);

    map.setView([selected.latitude, selected.longitude], 17);
    selectedRingRef.current.openTooltip();
    selectedRingRef.current.openPopup();

    const updateSelectedPoint = () => {
      const point = map.latLngToContainerPoint([selected.latitude, selected.longitude]);
      setSelectedScreenPoint({
        x: point.x,
        y: point.y,
      });
    };

    window.requestAnimationFrame(() => {
      updateSelectedPoint();
      window.requestAnimationFrame(updateSelectedPoint);
    });
  }, [focusVersion, items, mapReady, selectedPlaceId]);

  return (
    <div ref={mapHostRef} className="mapCanvasHost">
      <div ref={mapCanvasRef} className="mapCanvas" />
      {selectedScreenPoint ? (
        <div
          className="selectedMapPinOverlay"
          aria-hidden="true"
          style={{
            left: `${selectedScreenPoint.x}px`,
            top: `${selectedScreenPoint.y}px`,
          }}
        >
          <span />
        </div>
      ) : null}
    </div>
  );
}
