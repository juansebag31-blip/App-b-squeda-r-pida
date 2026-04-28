export function formatDistance(distanceMeters?: number) {
  if (distanceMeters === undefined) {
    return "Sin distancia";
  }

  if (distanceMeters < 1000) {
    return `${Math.round(distanceMeters)} m`;
  }

  return `${(distanceMeters / 1000).toFixed(1)} km`;
}

export function formatOpenState(isOpenNow?: boolean) {
  if (isOpenNow === undefined) {
    return "Horario no disponible";
  }

  return isOpenNow ? "Abierto ahora" : "Cerrado ahora";
}

export function formatPhoneLink(phone?: string) {
  if (!phone) {
    return undefined;
  }

  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}
