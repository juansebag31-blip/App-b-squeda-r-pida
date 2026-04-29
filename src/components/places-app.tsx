"use client";

import { useRef, useState, useTransition } from "react";
import { GoogleMap } from "@/components/google-map";
import { formatDistance, formatOpenState, formatPhoneLink } from "@/lib/format";
import { QUICK_CATEGORIES } from "@/lib/place-categories";
import type { PlaceDetail, PlaceSummary, SearchResponse } from "@/types/places";

const DEFAULT_QUERY = "ferreteria";
const DEFAULT_MANUAL_LOCATION = "San Juan, San Juan, Argentina";
const GRAN_SAN_JUAN_LOCATIONS = [
  { label: "San Juan", value: "San Juan, San Juan, Argentina" },
  { label: "Capital", value: "Capital, San Juan, Argentina" },
  { label: "Rawson", value: "Rawson, San Juan, Argentina" },
  { label: "Rivadavia", value: "Rivadavia, San Juan, Argentina" },
  { label: "Santa Lucia", value: "Santa Lucia, San Juan, Argentina" },
  { label: "Chimbas", value: "Chimbas, San Juan, Argentina" },
  { label: "Pocito", value: "Pocito, San Juan, Argentina" },
  { label: "Desamparados", value: "Desamparados, San Juan, Argentina" },
  { label: "Concepcion", value: "Concepcion, San Juan, Argentina" },
  { label: "Trinidad", value: "Trinidad, San Juan, Argentina" },
  { label: "Villa Krause", value: "Villa Krause, San Juan, Argentina" },
] as const;
const OTHER_SAN_JUAN_LOCATIONS = [
  { label: "Albardon", value: "Albardon, San Juan, Argentina" },
  { label: "Angaco", value: "Angaco, San Juan, Argentina" },
  { label: "Caucete", value: "Caucete, San Juan, Argentina" },
  { label: "Jachal", value: "Jachal, San Juan, Argentina" },
  { label: "San Martin", value: "San Martin, San Juan, Argentina" },
  { label: "Sarmiento", value: "Sarmiento, San Juan, Argentina" },
  { label: "Ullum", value: "Ullum, San Juan, Argentina" },
  { label: "Zonda", value: "Zonda, San Juan, Argentina" },
] as const;
const SAN_JUAN_LOCATIONS = [
  ...GRAN_SAN_JUAN_LOCATIONS,
  ...OTHER_SAN_JUAN_LOCATIONS,
] as const;
const FLOW_STEPS = [
  { id: "search", number: "1", label: "Buscar" },
  { id: "location", number: "2", label: "Localidad" },
  { id: "results", number: "3", label: "Resultado" },
  { id: "map", number: "4", label: "Mapa" },
] as const;
type FlowStepId = (typeof FLOW_STEPS)[number]["id"];

const getDirectionsUrl = (place: PlaceSummary) => {
  const destination = `${place.latitude},${place.longitude}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${destination}&destination_place_id=${encodeURIComponent(place.placeId)}&travelmode=driving`;
};

const sortPlacesByDistance = (places: PlaceSummary[]) =>
  [...places].sort(
    (placeA, placeB) =>
      (placeA.distanceMeters ?? Number.POSITIVE_INFINITY) -
      (placeB.distanceMeters ?? Number.POSITIVE_INFINITY),
  );

const getLocationLabel = (locationValue: string) =>
  SAN_JUAN_LOCATIONS.find((location) => location.value === locationValue)?.label ??
  locationValue.replace(", Argentina", "");

export function PlacesApp() {
  const heroSectionRef = useRef<HTMLElement | null>(null);
  const searchSectionRef = useRef<HTMLElement | null>(null);
  const resultsSectionRef = useRef<HTMLElement | null>(null);
  const mapSectionRef = useRef<HTMLDivElement | null>(null);
  const [mapFocusVersion, setMapFocusVersion] = useState(0);
  const [activeStep, setActiveStep] = useState<FlowStepId>("search");
  const [manualLocation, setManualLocation] = useState(DEFAULT_MANUAL_LOCATION);
  const strictZone = true;
  const [selectedCategory, setSelectedCategory] = useState<string | undefined>();
  const [results, setResults] = useState<PlaceSummary[]>([]);
  const [preferredZone, setPreferredZone] = useState<string | undefined>();
  const [appliedStrictZone, setAppliedStrictZone] = useState(false);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | undefined>();
  const [selectedPlace, setSelectedPlace] = useState<PlaceDetail | null>(null);
  const [copiedPlaceId, setCopiedPlaceId] = useState<string | undefined>();
  const [searchError, setSearchError] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [isSearching, startSearchTransition] = useTransition();
  const [isLoadingDetail, startDetailTransition] = useTransition();

  const loadPlaceDetail = async (placeId: string) => {
    startDetailTransition(async () => {
      setDetailError(null);

      const response = await fetch(`/api/places/${placeId}`);
      const payload = (await response.json()) as PlaceDetail & { error?: string };

      if (!response.ok) {
        setDetailError(payload.error ?? "No pudimos cargar el detalle del lugar.");
        return;
      }

      setSelectedPlace(payload);
    });
  };

  const getActiveQuery = (categoryOverride?: string) => {
    const activeCategory = categoryOverride ?? selectedCategory;
    return (
      QUICK_CATEGORIES.find((category) => category.id === activeCategory)?.label.toLowerCase() ??
      DEFAULT_QUERY
    );
  };

  const runSearch = (options?: {
    lat?: number;
    lng?: number;
    forceManual?: boolean;
    categoryOverride?: string;
    scrollToResults?: boolean;
  }) => {
    startSearchTransition(async () => {
      setSearchError(null);
      setDetailError(null);
      setSelectedPlace(null);
      setCopiedPlaceId(undefined);

      const nextCategory = options?.categoryOverride ?? selectedCategory;
      const nextQuery = getActiveQuery(nextCategory);
      const params = new URLSearchParams();
      params.set("query", nextQuery.trim() || DEFAULT_QUERY);

      if (nextCategory) {
        params.set("category", nextCategory);
      }

      const useManual = options?.forceManual ?? Boolean(manualLocation.trim());
      const lat = options?.lat;
      const lng = options?.lng;

      if (!useManual && lat !== undefined && lng !== undefined) {
        params.set("lat", String(lat));
        params.set("lng", String(lng));
      } else if (manualLocation.trim()) {
        params.set("locationText", manualLocation.trim());
        if (strictZone) {
          params.set("strictZone", "1");
        }
      }

      const response = await fetch(`/api/places/search?${params.toString()}`);
      const payload = (await response.json()) as SearchResponse & { error?: string };

      if (!response.ok) {
        setResults([]);
        setPreferredZone(undefined);
        setAppliedStrictZone(false);
        setSelectedPlaceId(undefined);
        setSearchError(payload.error ?? "No pudimos buscar lugares.");
        return;
      }

      const sortedItems = sortPlacesByDistance(payload.items);
      setResults(sortedItems);
      setPreferredZone(payload.preferredZone);
      setAppliedStrictZone(Boolean(payload.appliedStrictZone));
      setActiveStep("results");
      const firstPlace = sortedItems[0];
      setSelectedPlaceId(firstPlace?.placeId);

      if (firstPlace) {
        void loadPlaceDetail(firstPlace.placeId);
      }

      if (options?.scrollToResults) {
        window.requestAnimationFrame(() => {
          resultsSectionRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        });
      }
    });
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    runSearch({
      forceManual: Boolean(manualLocation.trim()),
      scrollToResults: true,
    });
  };

  const handleCategoryClick = (categoryId: string) => {
    setSelectedCategory(categoryId);
    setActiveStep("location");
    setResults([]);
    setPreferredZone(undefined);
    setAppliedStrictZone(false);
    setSelectedPlaceId(undefined);
    setSelectedPlace(null);
    setCopiedPlaceId(undefined);
    setSearchError(null);
    setDetailError(null);
    searchSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const focusPlaceOnMap = (placeId: string, options?: { scrollToMap?: boolean }) => {
    setSelectedPlaceId(placeId);
    setActiveStep("map");
    setMapFocusVersion((current) => current + 1);
    void loadPlaceDetail(placeId);

    if (options?.scrollToMap) {
      mapSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  };

  const openDirections = (place: PlaceSummary) => {
    window.location.href = getDirectionsUrl(place);
  };

  const copyAddress = async (place: PlaceSummary) => {
    try {
      await navigator.clipboard.writeText(place.address);
    } catch {
      const textArea = document.createElement("textarea");
      textArea.value = place.address;
      textArea.style.position = "fixed";
      textArea.style.opacity = "0";
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand("copy");
      document.body.removeChild(textArea);
    }

    setCopiedPlaceId(place.placeId);
    window.setTimeout(() => {
      setCopiedPlaceId((currentPlaceId) =>
        currentPlaceId === place.placeId ? undefined : currentPlaceId,
      );
    }, 1800);
  };

  const resetSearchFlow = () => {
    setActiveStep("search");
    setSelectedCategory(undefined);
    setResults([]);
    setPreferredZone(undefined);
    setAppliedStrictZone(false);
    setSelectedPlaceId(undefined);
    setSelectedPlace(null);
    setCopiedPlaceId(undefined);
    setSearchError(null);
    setDetailError(null);
    heroSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const activeSummary =
    results.find((item) => item.placeId === selectedPlaceId) ?? results[0] ?? null;
  const selectedManualLocation = SAN_JUAN_LOCATIONS.some(
    (location) => location.value === manualLocation,
  )
    ? manualLocation
    : "";
  const showResetButton = activeStep !== "search" || Boolean(selectedCategory) || results.length > 0;
  const activeCategoryLabel =
    QUICK_CATEGORIES.find((category) => category.id === selectedCategory)?.label ?? DEFAULT_QUERY;
  const googleMapsFallbackUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${activeCategoryLabel} en ${getLocationLabel(manualLocation)}, San Juan, Argentina`,
  )}`;
  const shouldShowGoogleMapsFallback =
    activeStep !== "search" && Boolean(selectedCategory) && results.length <= 2;

  return (
    <main className="shell">
      <nav className="flowSteps" aria-label="Progreso de busqueda">
        {FLOW_STEPS.map((step) => (
          <span
            key={step.id}
            className={step.id === activeStep ? "flowStep active" : "flowStep"}
          >
            <b>{step.number}</b>
            {step.label}
          </span>
        ))}
        {showResetButton ? (
          <button className="flowResetButton" type="button" onClick={resetSearchFlow}>
            Nueva busqueda
          </button>
        ) : null}
      </nav>

      <section ref={heroSectionRef} className="hero">
        <div className="heroCopy">
          <span className="eyebrow">Busqueda local</span>
          <h1>Encontra el lugar que quieres ahora en San Juan.</h1>
          <div className="heroCategoryBlock">
            <strong>Que lugar quieres buscar</strong>
            <div className="categories inHero">
              {QUICK_CATEGORIES.map((category) => (
                <button
                  key={category.id}
                  className={category.id === selectedCategory ? "chip active" : "chip"}
                  type="button"
                  onClick={() => handleCategoryClick(category.id)}
                >
                  <span>{category.emoji}</span>
                  {category.label}
                </button>
              ))}
            </div>
          </div>
        </div>

      </section>

      <section ref={searchSectionRef} className="searchPanel">
        <form className="searchForm" onSubmit={handleSubmit}>
          <label className="field">
            <span>Elegir localidad</span>
            <select
              value={selectedManualLocation}
              onChange={(event) => {
                if (!event.target.value) {
                  return;
                }

                setManualLocation(event.target.value);
                setActiveStep("location");
                setResults([]);
                setPreferredZone(undefined);
                setAppliedStrictZone(false);
                setSelectedPlaceId(undefined);
                setSelectedPlace(null);
                setCopiedPlaceId(undefined);
                setSearchError(null);
                setDetailError(null);
              }}
            >
              <option value="">Elegir localidad</option>
              <optgroup label="Gran San Juan">
                {GRAN_SAN_JUAN_LOCATIONS.map((location) => (
                  <option key={location.value} value={location.value}>
                    {location.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Otras zonas de San Juan">
                {OTHER_SAN_JUAN_LOCATIONS.map((location) => (
                  <option key={location.value} value={location.value}>
                    {location.label}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>

          <div className="formActions">
            <button className="primaryButton" type="submit" disabled={isSearching}>
              {isSearching ? "Buscando..." : "Buscar el lugar"}
            </button>
          </div>
        </form>
      </section>

      {searchError ? <div className="errorBanner">{searchError}</div> : null}

      <section ref={resultsSectionRef} className="contentGrid">
        <div className="resultsColumn">
          <div className="sectionHeader">
            <h2>Resultados cercanos</h2>
            <p className="resultsCount">
              {results.length
                ? `${results.length} resultado${results.length === 1 ? "" : "s"}. Toca un lugar para verlo en el mapa.`
                : "Todavia no hay resultados."}
            </p>
          </div>

          {preferredZone ? (
            <div className={appliedStrictZone ? "infoBanner strict" : "infoBanner relaxed"}>
              {appliedStrictZone
                ? `Mostrando solo resultados de ${preferredZone === "santa lucia" ? "Santa Lucia" : preferredZone[0].toUpperCase() + preferredZone.slice(1)}.`
                : `Mostrando resultados de ${preferredZone === "santa lucia" ? "Santa Lucia" : preferredZone[0].toUpperCase() + preferredZone.slice(1)} y alrededores.`}
            </div>
          ) : null}

          {results.length ? (
            <div className="resultsTools">
              <span>Mas cercano primero</span>
              <small>Ordenado por distancia</small>
            </div>
          ) : null}

          {shouldShowGoogleMapsFallback ? (
            <div className="googleFallbackCard">
              <div>
                <strong>Quieres buscar mas opciones?</strong>
                <p>
                  Si ves pocos resultados aca, podes abrir esta misma busqueda en
                  Google Maps.
                </p>
              </div>
              <a className="primaryButton" href={googleMapsFallbackUrl}>
                Buscar esta categoria en Google Maps
              </a>
            </div>
          ) : null}

          <div className="resultsList">
            {results.map((item) => (
              <article
                key={item.placeId}
                className={item.placeId === activeSummary?.placeId ? "resultCard active" : "resultCard"}
              >
                <div className="resultTopline">
                  <span className="tag">{item.categoryLabel ?? "Busqueda libre"}</span>
                  {item.zoneLabel ? <span className="tag zoneTag">{item.zoneLabel}</span> : null}
                  <span>{formatDistance(item.distanceMeters)}</span>
                </div>
                <h3>{item.name}</h3>
                <p>{item.address}</p>
                <div className="resultActions">
                  <button
                    className="resultTapHint"
                    type="button"
                    onClick={() => focusPlaceOnMap(item.placeId, { scrollToMap: true })}
                  >
                    Ver en mapa
                  </button>
                  <button
                    className="copyButton"
                    type="button"
                    onClick={() => void copyAddress(item)}
                  >
                    {copiedPlaceId === item.placeId ? "Direccion copiada" : "Copiar direccion"}
                  </button>
                </div>
                <div className="resultMeta">
                  <span>{formatOpenState(item.isOpenNow)}</span>
                  <span>{item.phone ?? "Telefono no disponible"}</span>
                </div>
              </article>
            ))}
          </div>
        </div>

        <div className="mapColumn">
          <div ref={mapSectionRef} className="mapCard">
            <div className="sectionHeader">
              <h2>Mapa</h2>
            </div>
            <div className="mapStage">
              <GoogleMap
                items={results}
                selectedPlaceId={activeSummary?.placeId}
                focusVersion={mapFocusVersion}
                center={
                  activeSummary
                    ? { lat: activeSummary.latitude, lng: activeSummary.longitude }
                    : undefined
                }
                onSelect={(placeId) => focusPlaceOnMap(placeId)}
              />
              {activeSummary ? (
                <button
                  className="mapRecenterButton"
                  type="button"
                  onClick={() => focusPlaceOnMap(activeSummary.placeId)}
                >
                  Volver al lugar marcado
                </button>
              ) : null}
            </div>
            {activeSummary ? (
              <div className="mapQuickActions">
                <a
                  className="primaryButton"
                  href={getDirectionsUrl(activeSummary)}
                  onClick={() => openDirections(activeSummary)}
                >
                  Como llegar
                </a>
                <button className="ghostButton" type="button" onClick={resetSearchFlow}>
                  Nueva busqueda
                </button>
              </div>
            ) : null}
          </div>

          <div className="detailCard">
            <div className="sectionHeader">
              <h2>Detalle del lugar</h2>
              {isLoadingDetail ? <p>Cargando detalle...</p> : null}
            </div>

            {activeSummary ? (
              <div className="detailBody">
                <h3>{selectedPlace?.name ?? activeSummary.name}</h3>
                <p className="detailAddress">
                  {selectedPlace?.address ?? activeSummary.address}
                </p>

                <div className="detailMetrics">
                  <div>
                    <strong>Estado</strong>
                    <span>{formatOpenState(selectedPlace?.isOpenNow ?? activeSummary.isOpenNow)}</span>
                  </div>
                  <div>
                    <strong>Distancia</strong>
                    <span>{formatDistance(activeSummary.distanceMeters)}</span>
                  </div>
                  <div>
                    <strong>Telefono</strong>
                    <span>{selectedPlace?.phone ?? activeSummary.phone ?? "No disponible"}</span>
                  </div>
                </div>

                <div className="detailActions">
                  <a
                    className="primaryButton"
                    href={getDirectionsUrl(activeSummary)}
                    onClick={() => openDirections(activeSummary)}
                  >
                    Como llegar
                  </a>
                  {formatPhoneLink(selectedPlace?.phone ?? activeSummary.phone) ? (
                    <a
                      className="ghostButton"
                      href={formatPhoneLink(selectedPlace?.phone ?? activeSummary.phone)}
                    >
                      Llamar
                    </a>
                  ) : null}
                  <button
                    className="ghostButton"
                    type="button"
                    onClick={() => void copyAddress(activeSummary)}
                  >
                    {copiedPlaceId === activeSummary.placeId
                      ? "Direccion copiada"
                      : "Copiar direccion"}
                  </button>
                  {selectedPlace?.website ? (
                    <a className="ghostButton" href={selectedPlace.website} target="_blank" rel="noreferrer">
                      Sitio web
                    </a>
                  ) : null}
                </div>

                {selectedPlace?.openingHours?.length ? (
                  <div className="hoursBox">
                    <strong>Horarios</strong>
                    <ul>
                      {selectedPlace.openingHours.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <div className="hoursBox">
                    <strong>Horarios</strong>
                    <p>No hay horarios publicados para este lugar.</p>
                  </div>
                )}

                {detailError ? <div className="errorInline">{detailError}</div> : null}
              </div>
            ) : (
              <div className="emptyState">
                <h3>Busca un lugar para empezar</h3>
                <p>
                  La app esta lista para mostrar resultados cercanos, detalle del
                  comercio y acceso rapido al mapa.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
