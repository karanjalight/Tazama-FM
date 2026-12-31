"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { archiveBranch, createBranch } from "@/app/business/actions";
import { registerDevice } from "@/app/business/locations/actions";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMissingSchemaError } from "@/lib/business/ad-screens";
import { getBusinessViewer } from "@/lib/business/viewer";
import { VEHICLE_TYPES, normalizePlate, vehicleDisplayName } from "@/lib/transport/fleet-rules";
import { TRANSPORT_SCHEMA_HINT, getVehicle } from "@/lib/transport/queries";
import type { ActionResult, BusinessViewer } from "@/lib/business/types";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

const routeIdSchema = z.uuid().nullable();
const typeSchema = z.enum(VEHICLE_TYPES);
const seatsSchema = z.number().int().min(1, "Enter the number of seats.").max(120, "Enter 120 seats or fewer.");

const vehicleSchema = z.object({
  plate: z.string().max(20),
  nickname: z.string().trim().max(40).optional(),
  vehicleType: typeSchema,
  seats: seatsSchema,
  routeId: routeIdSchema,
  genres: z.array(z.string()),
});

const updateSchema = z.object({ branchId: z.uuid(), vehicleType: typeSchema, seats: seatsSchema, routeId: routeIdSchema });

const routeSchema = z.object({
  code: z.string().trim().min(1, "Enter the route number.").max(12),
  origin: z.string().trim().min(2, "Enter where the route starts.").max(60),
  destination: z.string().trim().min(2, "Enter where the route ends.").max(60),
});

/** Owner or admin of a transport business; managers only see their vehicles. */
async function requireFleetAdmin(): Promise<
  { ok: true; viewer: BusinessViewer; admin: AdminClient } | { ok: false; error: string }
> {
  const viewer = await getBusinessViewer();
  if (!viewer || viewer.role === "manager" || viewer.vertical !== "transport") {
    return { ok: false, error: "You don't have permission to manage this fleet." };
  }
  const admin = createAdminClient();
  return admin ? { ok: true, viewer, admin } : { ok: false, error: "Not configured (missing service-role key)." };
}

async function ownsRoute(admin: AdminClient, businessId: string, routeId: string | null): Promise<boolean> {
  if (!routeId) return true;
  const { data } = await admin.from("transport_routes").select("id").eq("id", routeId).eq("business_id", businessId).maybeSingle();
  return !!data;
}

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Check the details and try again.";
}

function revalidateFleet() {
  for (const path of ["/business/fleet", "/business/routes", "/business/dashboard"]) revalidatePath(path);
}

export type CreateVehicleResult =
  | { ok: true; slug: string; /** Null when the vehicle was added but its screen wasn't. */ code: string | null }
  | { ok: false; error: string };

/** Adds a vehicle with its first screen, and returns the code to type on that screen. */
export async function createVehicle(input: z.infer<typeof vehicleSchema>): Promise<CreateVehicleResult> {
  const gate = await requireFleetAdmin();
  if (!gate.ok) return gate;
  const { viewer, admin } = gate;

  const parsed = vehicleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const plate = normalizePlate(parsed.data.plate);
  if (!plate) return { ok: false, error: "Enter a valid number plate, like KDA 123A." };

  // Checked before anything is created, so a mistake leaves nothing behind.
  const { data: taken, error: lookupError } = await admin
    .from("transport_vehicles")
    .select("branch_id")
    .eq("business_id", viewer.businessId)
    .eq("plate", plate)
    .maybeSingle();
  if (lookupError) {
    return { ok: false, error: isMissingSchemaError(lookupError) ? TRANSPORT_SCHEMA_HINT : "Could not check that plate. Try again." };
  }
  if (taken) return { ok: false, error: `${plate} is already in your fleet.` };
  if (!(await ownsRoute(admin, viewer.businessId, parsed.data.routeId))) return { ok: false, error: "Route not found." };

  const created = await createBranch({ name: vehicleDisplayName(plate, parsed.data.nickname), genres: parsed.data.genres });
  if (!created.ok) return created;

  const { data: branch } = await admin.from("branches").select("room_id, slug").eq("id", created.branchId).single();
  if (!branch) return { ok: false, error: "Could not finish adding the vehicle." };

  // A venue's default room has no branch_id. A vehicle's needs one: screen
  // pairing, announcements and ad estimates all find rooms through it.
  const { error: roomError } = await admin
    .from("rooms")
    .update({ branch_id: created.branchId, capacity: parsed.data.seats, room_type: "Vehicle" })
    .eq("id", branch.room_id);
  const { error: vehicleError } = roomError
    ? { error: roomError }
    : await admin.from("transport_vehicles").insert({
        branch_id: created.branchId,
        business_id: viewer.businessId,
        route_id: parsed.data.routeId,
        plate,
        vehicle_type: parsed.data.vehicleType,
        seats: parsed.data.seats,
      });
  if (vehicleError) {
    console.error("createVehicle: failed, removing the half-made vehicle", vehicleError);
    // The branch was made moments ago by this call; its room cascades to it.
    await admin.from("rooms").delete().eq("id", branch.room_id);
    return { ok: false, error: vehicleError.code === "23505" ? `${plate} is already in your fleet.` : "Could not add the vehicle." };
  }

  const screen = await registerDevice({ branchId: created.branchId, roomId: branch.room_id, name: `${plate} screen`, kind: "screen" });
  revalidateFleet();
  return { ok: true, slug: branch.slug, code: screen.ok ? screen.code : null };
}

export async function updateVehicle(input: z.infer<typeof updateSchema>): Promise<ActionResult> {
  const gate = await requireFleetAdmin();
  if (!gate.ok) return gate;
  const { viewer, admin } = gate;
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const found = await getVehicle(viewer, parsed.data.branchId);
  if (!found) return { ok: false, error: "Vehicle not found." };
  if (!(await ownsRoute(admin, viewer.businessId, parsed.data.routeId))) return { ok: false, error: "Route not found." };

  const { error } = await admin
    .from("transport_vehicles")
    .update({ vehicle_type: parsed.data.vehicleType, seats: parsed.data.seats, route_id: parsed.data.routeId })
    .eq("branch_id", found.branch.id);
  // Ad estimates read the seat count from the room.
  const { error: roomError } = error
    ? { error }
    : await admin.from("rooms").update({ capacity: parsed.data.seats }).eq("id", found.branch.roomId);
  if (roomError) return { ok: false, error: "Could not save the vehicle." };
  revalidateFleet();
  revalidatePath(`/business/fleet/${found.vehicle.slug}`);
  return { ok: true };
}

/** Archives the vehicle and frees its plate. Past ad results are kept. */
export async function removeVehicle(input: { branchId: string }): Promise<ActionResult> {
  const gate = await requireFleetAdmin();
  if (!gate.ok) return gate;
  const found = await getVehicle(gate.viewer, String(input.branchId));
  if (!found) return { ok: false, error: "Vehicle not found." };
  const archived = await archiveBranch({ branchId: found.branch.id });
  if (!archived.ok) return archived;
  const { error } = await gate.admin.from("transport_vehicles").delete().eq("branch_id", found.branch.id);
  if (error) console.error("removeVehicle: archived, but the plate is still held", error);
  revalidateFleet();
  return { ok: true };
}

export async function createRoute(input: z.infer<typeof routeSchema>): Promise<ActionResult> {
  const gate = await requireFleetAdmin();
  if (!gate.ok) return gate;
  const parsed = routeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const { error } = await gate.admin.from("transport_routes").insert({ business_id: gate.viewer.businessId, ...parsed.data });
  if (error) {
    if (error.code === "23505") return { ok: false, error: `Route ${parsed.data.code} already exists.` };
    return { ok: false, error: isMissingSchemaError(error) ? TRANSPORT_SCHEMA_HINT : "Could not add the route." };
  }
  revalidateFleet();
  return { ok: true };
}

/** Vehicles on the route stay in the fleet, without a route. */
export async function deleteRoute(input: { routeId: string }): Promise<ActionResult> {
  const gate = await requireFleetAdmin();
  if (!gate.ok) return gate;
  if (!z.uuid().safeParse(input.routeId).success) return { ok: false, error: "Route not found." };
  const { error } = await gate.admin
    .from("transport_routes")
    .delete()
    .eq("id", input.routeId)
    .eq("business_id", gate.viewer.businessId);
  if (error) return { ok: false, error: "Could not remove the route." };
  revalidateFleet();
  return { ok: true };
}
