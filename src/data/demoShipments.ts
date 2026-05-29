import { Shipment, TimelineEvent } from "../lib/types";

const baseTimeline = (progress: number): TimelineEvent[] => [
  { status: "Order received", time: "08:10 AM" },
  { status: "Packed for dispatch", time: "10:25 AM" },
  { status: "In transit", time: "01:40 PM" },
  {
    status: progress >= 100 ? "Delivered" : "Arriving at hub",
    time: "04:15 PM",
  },
];

export const demoShipments: Shipment[] = [
  {
    id: "fedx-1001",
    customerName: "Metro Auto Parts",
    packageName: "Brake Rotor Set",
    origin: { lat: 40.7128, lng: -74.006, name: "New York, USA" },
    destination: { lat: 34.0522, lng: -118.2437, name: "Los Angeles, USA" },
    progress: 42,
    status: "In Transit",
    timeline: baseTimeline(42),
  },
  {
    id: "fedx-1002",
    customerName: "Northline Motors",
    packageName: "Transmission Filter Kit",
    origin: { lat: 51.5072, lng: -0.1276, name: "London, UK" },
    destination: { lat: 48.8566, lng: 2.3522, name: "Paris, France" },
    progress: 76,
    status: "Cross-border transfer",
    timeline: baseTimeline(76),
  },
  {
    id: "fedx-1003",
    customerName: "Cascade Fleet Supply",
    packageName: "Suspension Components",
    origin: { lat: 35.6762, lng: 139.6503, name: "Tokyo, Japan" },
    destination: { lat: 1.3521, lng: 103.8198, name: "Singapore" },
    progress: 100,
    status: "Delivered",
    timeline: baseTimeline(100),
  },
];

export const DEMO_ADMIN_PASSWORD =
  import.meta.env.VITE_DEMO_ADMIN_PASSWORD || "admin123";
