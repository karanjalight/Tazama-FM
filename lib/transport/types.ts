/** Shared transport types. Safe on client + server. */
import type { GenreVotes } from "@/lib/transport/shared-playlist";

export interface TransportRoute {
  id: string;
  code: string;
  origin: string;
  destination: string;
}

/** What only a vehicle has, on top of its branch. */
export interface Vehicle {
  branchId: string;
  slug: string;
  name: string;
  plate: string;
  vehicleType: string;
  seats: number;
  route: TransportRoute | null;
}

/** A vehicle plus its live state, for the fleet list and overview. */
export interface FleetVehicle extends Vehicle {
  screens: number;
  screensOnline: number;
  lastSeenAt: string | null;
  nowPlaying: string | null;
  onBoard: number;
  passengersToday: number;
}

export interface PassengerDay {
  date: string;
  passengers: number;
}

export interface PassengerStats {
  days: PassengerDay[];
  total: number;
  genres: GenreVotes[];
  byBranch: Record<string, number>;
}

/** What a passenger's phone shows about the shared playlist. */
export interface RideMix {
  onBoard: number;
  mine: string[];
  votes: { genre: string; label: string; passengers: number }[];
}

/** Set on a paired device when its "location" is a vehicle. */
export interface PairVehicle {
  branchId: string;
  plate: string;
  route: string | null;
}
