import type { LatLng } from "./geo";

export interface Place {
  id: string;
  name: string;
  pos: LatLng;
}

/** Sample starting points in Chennai (approximate coordinates). */
export const START_LOCATIONS: Place[] = [
  { id: "tambaram", name: "Tambaram", pos: [12.9249, 80.1] },
  { id: "chromepet", name: "Chromepet", pos: [12.9516, 80.1462] },
  { id: "pallavaram", name: "Pallavaram", pos: [12.9675, 80.1491] },
  { id: "guindy", name: "Guindy", pos: [13.0067, 80.2206] },
  { id: "adyar", name: "Adyar", pos: [13.0012, 80.2565] },
  { id: "velachery", name: "Velachery", pos: [12.9815, 80.218] },
];

export const HOSPITALS: Place[] = [
  { id: "rgggh", name: "Rajiv Gandhi Government General Hospital", pos: [13.0806, 80.2767] },
  { id: "kilpauk", name: "Govt. Kilpauk Medical College Hospital", pos: [13.0781, 80.2427] },
  {
    id: "omandurar",
    name: "Govt. Omandurar Multi Super Speciality Hospital",
    pos: [13.0692, 80.2743],
  },
  { id: "kmc-tambaram", name: "Govt. Hospital Tambaram (Chest Hospital)", pos: [12.9361, 80.1211] },
];

/** Landmarks used to name simulated junctions. */
export const LANDMARKS: Place[] = [
  ...START_LOCATIONS,
  { id: "meenambakkam", name: "Meenambakkam", pos: [12.9876, 80.1757] },
  { id: "alandur", name: "Alandur", pos: [12.9975, 80.2006] },
  { id: "saidapet", name: "Saidapet", pos: [13.0213, 80.2231] },
  { id: "nandanam", name: "Nandanam", pos: [13.03, 80.24] },
  { id: "teynampet", name: "Teynampet", pos: [13.0405, 80.2503] },
  { id: "gemini", name: "Gemini Flyover", pos: [13.0505, 80.2507] },
  { id: "thousandlights", name: "Thousand Lights", pos: [13.058, 80.256] },
  { id: "egmore", name: "Egmore", pos: [13.0732, 80.2609] },
  { id: "central", name: "Chennai Central", pos: [13.0827, 80.2757] },
  { id: "kotturpuram", name: "Kotturpuram", pos: [13.0186, 80.24] },
  { id: "mylapore", name: "Mylapore", pos: [13.0339, 80.2619] },
  { id: "tnagar", name: "T. Nagar", pos: [13.0418, 80.2341] },
  { id: "ashoknagar", name: "Ashok Nagar", pos: [13.0358, 80.2121] },
  { id: "vadapalani", name: "Vadapalani", pos: [13.05, 80.2121] },
  { id: "aminjikarai", name: "Aminjikarai", pos: [13.0732, 80.2241] },
  { id: "chetpet", name: "Chetpet", pos: [13.0714, 80.2417] },
  { id: "royapettah", name: "Royapettah", pos: [13.0547, 80.2643] },
  { id: "selaiyur", name: "Selaiyur", pos: [12.9177, 80.1385] },
];

export const placeById = (list: Place[], id: string): Place =>
  list.find((p) => p.id === id) ?? list[0]!;
