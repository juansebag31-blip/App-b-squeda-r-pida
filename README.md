# Maps Nearby

Aplicación web responsive para encontrar servicios y comercios cercanos en San Juan mediante datos abiertos de OpenStreetMap.

[Ver demo](https://app-b-squeda-r-pida.vercel.app)

> El repositorio conserva su nombre actual `App-b-squeda-r-pida`; **Maps Nearby** es el nombre del producto.

## Problema

Buscar rápidamente un comercio o servicio próximo suele requerir recorrer resultados poco relevantes o salir de la aplicación. El desafío es ofrecer una búsqueda simple, localizada y usable desde el teléfono sin depender de una clave comercial.

## Solución

Maps Nearby combina una interfaz guiada, un mapa Leaflet y rutas internas de Next.js que consultan Nominatim. La aplicación prioriza resultados de San Juan, permite elegir localidades y categorías, ordena por distancia y muestra datos disponibles del lugar.

## Funcionalidades verificadas

- Categorías rápidas para comercios, salud, gastronomía, alojamiento y otros servicios.
- Selector de localidades del Gran San Juan y otras zonas de la provincia.
- Búsqueda manual contextualizada en San Juan.
- API interna que acepta coordenadas `lat`/`lng` y puede resolver ubicación inversa.
- Filtro estricto por zona cuando la búsqueda parte de una localidad seleccionada.
- Resultados ordenados por distancia con cálculo Haversine.
- Mapa interactivo con marcadores mediante Leaflet y teselas de OpenStreetMap.
- Detalle disponible durante la sesión, dirección, teléfono, horario y sitio web cuando el proveedor entrega esos datos.
- Copia de dirección, apertura de indicaciones y respaldo de búsqueda en Google Maps cuando hay pocos resultados.
- Caché temporal en memoria y límite básico de consultas por IP.
- Mensajes de error para entradas inválidas, exceso de consultas y fallos del proveedor.

## Stack

- Next.js 16 con App Router y Route Handlers
- React 19
- TypeScript
- Leaflet
- OpenStreetMap
- Nominatim
- ESLint
- Vercel

## Arquitectura

```mermaid
flowchart LR
    U[Interfaz React] --> S["/api/places/search"]
    S --> N[Nominatim]
    N --> S
    S --> U
    U --> D["/api/places/:placeId"]
    U --> L[Leaflet]
    L --> O[Teselas OpenStreetMap]
```

- `src/components/places-app.tsx`: flujo de búsqueda, filtros, resultados y acciones.
- `src/components/google-map.tsx`: integración de Leaflet; el nombre del componente es heredado, pero el mapa visible usa OpenStreetMap.
- `src/app/api/places/search/route.ts`: validación, rate limit, caché y búsqueda.
- `src/app/api/places/[placeId]/route.ts`: detalle cacheado de un resultado de la sesión.
- `src/lib/google-places.ts`: nombre heredado del módulo que actualmente implementa Nominatim/OSM.
- `src/lib/geo.ts`: cálculo de distancia.

## Flujo de búsqueda

1. La persona elige una categoría y una localidad.
2. El cliente crea los parámetros de búsqueda y llama a `/api/places/search`.
3. La ruta valida la entrada y limita a 40 consultas por minuto por IP en la instancia activa.
4. Nominatim geocodifica la localidad y busca lugares con contexto argentino.
5. El servidor filtra y puntúa coincidencias de San Juan, calcula distancias y devuelve hasta 12 resultados.
6. La interfaz ordena los resultados, selecciona el primero y representa los marcadores en Leaflet.

## Geolocalización

La capa de servidor admite coordenadas y contiene geocodificación inversa para ese flujo. La interfaz pública actual trabaja principalmente con localidades manuales predefinidas; no solicita automáticamente permiso de ubicación del navegador. Esta diferencia se documenta para no presentar GPS como una función completa de la UI.

## Proveedores cartográficos

| Servicio | Uso real actual |
| --- | --- |
| OpenStreetMap | Teselas del mapa y enlaces externos |
| Leaflet | Renderizado del mapa y marcadores |
| Nominatim | Geocodificación, búsqueda y detalle disponible |
| Overpass API | **No está integrada en el código actual** |

Versiones anteriores del README mencionaban Overpass API, pero no existe una llamada a ese servicio en el repositorio actual. Integrarlo sería una mejora futura, no una funcionalidad disponible.

## Manejo de resultados y errores

- Las respuestas se guardan durante cinco minutos en una caché en memoria de la instancia.
- El detalle solo puede recuperarse para lugares obtenidos y cacheados en esa sesión.
- Coordenadas inválidas y búsquedas sin ubicación devuelven `400`.
- El límite de consultas devuelve `429`.
- Los fallos de Nominatim se convierten en una respuesta `502` con mensaje visible.
- Si hay dos resultados o menos, la interfaz ofrece continuar la misma consulta en Google Maps.

## Limitaciones

- Nominatim y las teselas públicas de OpenStreetMap tienen políticas y límites de uso; no son una infraestructura dedicada para tráfico alto.
- La caché y el rate limit viven en memoria: pueden reiniciarse y no se comparten entre instancias serverless.
- La disponibilidad de teléfono, horario, sitio web y estado de apertura depende de los datos públicos de cada lugar.
- El detalle no se consulta nuevamente al proveedor; depende del resultado almacenado durante la sesión.
- La interfaz está enfocada actualmente en San Juan, Argentina.

## Decisiones técnicas

- **Proveedores abiertos:** permiten un prototipo funcional sin claves privadas.
- **Rutas internas:** centralizan validación, caché y comunicación con Nominatim.
- **Cálculo Haversine:** ordena resultados con una métrica reproducible.
- **Contexto geográfico explícito:** reduce coincidencias fuera de San Juan.
- **Leaflet cargado en cliente:** evita ejecutar una biblioteca dependiente del DOM durante el renderizado del servidor.

## Aprendizajes

El proyecto permitió practicar integración de servicios geográficos, normalización de resultados externos, rutas API, cálculo de distancias, manejo de límites gratuitos y diseño de una experiencia de búsqueda orientada a móvil.

## Estado actual

MVP desplegado y funcional para búsquedas livianas en San Juan. La adaptación a tráfico elevado, un proveedor dedicado, GPS visible en la interfaz y una fuente de lugares basada en Overpass permanecen pendientes.

No hay capturas actuales de la interfaz dentro del repositorio.

## Desarrollo local

```powershell
git clone https://github.com/juansebag31-blip/App-b-squeda-r-pida.git
Set-Location App-b-squeda-r-pida
npm install
npm run dev
```

Abrir [http://localhost:3000](http://localhost:3000).

La versión actual no requiere claves. [`.env.example`](.env.example) deja constancia de esa condición.

## Scripts

```powershell
npm run dev
npm run build
npm run start
npm run lint
```
