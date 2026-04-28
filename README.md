# Maps Nearby

Aplicacion web responsive para encontrar lugares cercanos con herramientas gratuitas.

## Stack gratuito actual

- OpenStreetMap para base cartografica
- Leaflet para el mapa interactivo
- Nominatim para geocodificacion y busqueda de texto
- Overpass API para lugares por categoria y proximidad

## Ejecutar

```bash
npm.cmd run dev
```

Abre `http://localhost:3000`.

## Flujo actual

- Busqueda por texto libre y categorias rapidas.
- Geolocalizacion del navegador con fallback manual.
- API interna en Next.js para consultar servicios OSM.
- Lista de resultados, detalle del lugar y mapa interactivo sin claves.

## Endpoints internos

- `GET /api/places/search`
- `GET /api/places/:placeId`

## Importante

- Esta version esta pensada para desarrollo y pruebas livianas.
- Nominatim publico tiene limites estrictos de uso.
- Si la app escala, conviene migrar a un proveedor propio o dedicado.
