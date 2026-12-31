import type { PairDevice } from "@/lib/pair/types";

/** The heading for a paired screen: the vehicle and its route, or the screen and its room. */
export function pairPlace(device: PairDevice): { title: string; place: string } {
  if (device.vehicle) return { title: device.branchName ?? device.vehicle.plate, place: device.vehicle.route ?? "" };
  return { title: device.name, place: [device.roomName, device.branchName].filter(Boolean).join(" · ") };
}
