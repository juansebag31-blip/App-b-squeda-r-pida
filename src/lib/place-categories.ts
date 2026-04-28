export const QUICK_CATEGORIES = [
  { id: "hardware_store", label: "Ferreteria", emoji: "🔧" },
  { id: "pharmacy", label: "Farmacia", emoji: "💊" },
  { id: "supermarket", label: "Supermercado", emoji: "🛒" },
  { id: "gas_station", label: "Estacion de servicio", emoji: "⛽" },
  { id: "hospital", label: "Hospital", emoji: "🏥" },
  { id: "atm", label: "Cajero", emoji: "🏧" },
  { id: "restaurant", label: "Restaurante", emoji: "🍽️" },
  { id: "hotel", label: "Hotel", emoji: "🏨" },
  { id: "hostel", label: "Hostel", emoji: "🛏️" },
  { id: "convenience", label: "Kiosco", emoji: "🍬" },
  { id: "bakery", label: "Panaderia", emoji: "🥐" },
  { id: "veterinary", label: "Veterinaria", emoji: "🐾" },
  { id: "magnetic_resonance", label: "Resonancia magnetica", emoji: "🧲" },
  { id: "ct_scan", label: "Tomografia", emoji: "🩻" },
] as const;

export function getCategoryLabel(category?: string) {
  return QUICK_CATEGORIES.find((item) => item.id === category)?.label;
}
