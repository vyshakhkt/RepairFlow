import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const rootEnv = resolve(dirname(fileURLToPath(import.meta.url)), "../../../.env");
try { process.loadEnvFile(rootEnv); } catch (error) {
  if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
}
import { hash } from "bcryptjs";
import { AppointmentStatus, PickupStatus, PickupType, PrismaClient, RepairStatus, UserRole, VehicleType, WorkshopStatus } from "@prisma/client";

const prisma = new PrismaClient();
const demoPassword = "RepairFlow-Demo-2026!";

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Demo seed is disabled when NODE_ENV=production.");
  }

  const passwordHash = await hash(demoPassword, 12);
  const users = await Promise.all([
    prisma.user.upsert({ where: { email: "customer@repairflow.demo" }, update: { passwordHash }, create: { email: "customer@repairflow.demo", passwordHash, fullName: "Demo Customer", phone: "+910000000001", role: UserRole.CUSTOMER } }),
    prisma.user.upsert({ where: { email: "owner@repairflow.demo" }, update: { passwordHash }, create: { email: "owner@repairflow.demo", passwordHash, fullName: "Demo Workshop Owner", phone: "+910000000002", role: UserRole.WORKSHOP_OWNER } }),
    prisma.user.upsert({ where: { email: "owner.home@repairflow.demo" }, update: { passwordHash }, create: { email: "owner.home@repairflow.demo", passwordHash, fullName: "Home Pickup Owner", phone: "+910000000003", role: UserRole.WORKSHOP_OWNER } }),
    prisma.user.upsert({ where: { email: "owner.none@repairflow.demo" }, update: { passwordHash }, create: { email: "owner.none@repairflow.demo", passwordHash, fullName: "No Pickup Owner", phone: "+910000000004", role: UserRole.WORKSHOP_OWNER } }),
    prisma.user.upsert({ where: { email: "admin@repairflow.demo" }, update: { passwordHash }, create: { email: "admin@repairflow.demo", passwordHash, fullName: "Demo Administrator", role: UserRole.ADMIN } }),
  ]);
  const [customer, owner, homeOwner, noPickupOwner] = users;
  if (!customer || !owner || !homeOwner || !noPickupOwner) throw new Error("Unable to create seed users.");

  const workshops = [
    { ownerId: owner.id, name: "Northstar Auto Care", description: "Sample workshop for RepairFlow demonstrations.", address: "12 Sample Market Road", locality: "Indiranagar", latitude: 12.9784, longitude: 77.6408, phone: "+910000000102", status: WorkshopStatus.APPROVED },
    { ownerId: homeOwner.id, name: "Green Lane Garage", description: "Sample workshop offering home collection only.", address: "8 Demo Park Street", locality: "Domlur", latitude: 12.9602, longitude: 77.6387, phone: "+910000000103", status: WorkshopStatus.APPROVED },
    { ownerId: noPickupOwner.id, name: "Workshop Pending Review", description: "Sample workshop with pickup disabled and pending verification.", address: "21 Example Avenue", locality: "Ulsoor", latitude: 12.9817, longitude: 77.6190, phone: "+910000000104", status: WorkshopStatus.PENDING },
  ];

  const createdWorkshops = [];
  for (const data of workshops) {
    const workshop = await prisma.workshop.upsert({ where: { ownerId: data.ownerId }, update: data, create: data });
    createdWorkshops.push(workshop);
  }
  const [fullPickup, homeOnly, disabled] = createdWorkshops;
  if (!fullPickup || !homeOnly || !disabled) throw new Error("Unable to create seed workshops.");

  const vehicle = await prisma.vehicle.upsert({
    where: { customerId_registrationNumber: { customerId: customer.id, registrationNumber: "DEMO-001" } },
    update: { brand: "Sample Motors", model: "City Hatch", fuelType: "Petrol", type: VehicleType.FOUR_WHEELER },
    create: { customerId: customer.id, type: VehicleType.FOUR_WHEELER, brand: "Sample Motors", model: "City Hatch", registrationNumber: "DEMO-001", fuelType: "Petrol", details: "Fictional seed vehicle" },
  });

  const service = await prisma.service.upsert({
    where: { workshopId_name: { workshopId: fullPickup.id, name: "Periodic service" } },
    update: { price: 2499, durationMinutes: 90, active: true },
    create: { workshopId: fullPickup.id, name: "Periodic service", description: "Sample scheduled maintenance service", price: 2499, durationMinutes: 90 },
  });
  await prisma.service.upsert({
    where: { workshopId_name: { workshopId: homeOnly.id, name: "Vehicle inspection" } },
    update: { price: 800, durationMinutes: 60, active: true },
    create: { workshopId: homeOnly.id, name: "Vehicle inspection", description: "Sample inspection service", price: 800, durationMinutes: 60 },
  });
  await prisma.service.upsert({
    where: { workshopId_name: { workshopId: disabled.id, name: "Basic service" } },
    update: { price: 1200, durationMinutes: 60, active: true },
    create: { workshopId: disabled.id, name: "Basic service", description: "Sample maintenance service", price: 1200, durationMinutes: 60 },
  });

  for (const workshop of createdWorkshops) {
    for (let weekday = 1; weekday <= 6; weekday += 1) {
      await prisma.workingHour.upsert({
        where: { workshopId_weekday: { workshopId: workshop.id, weekday } },
        update: { opensAt: "09:00", closesAt: "18:00", appointmentCapacity: 2 },
        create: { workshopId: workshop.id, weekday, opensAt: "09:00", closesAt: "18:00", appointmentCapacity: 2 },
      });
    }
  }

  const technicians = [];
  for (const [workshop, name, pickupCapable] of [[fullPickup, "Sample Technician A", true], [fullPickup, "Sample Technician B", true], [homeOnly, "Sample Technician C", true]] as const) {
    const technician = await prisma.technician.upsert({
      where: { id: `${workshop.id.slice(0, 8)}-0000-4000-8000-000000000001` },
      update: { workshopId: workshop.id, name, active: true, pickupCapable },
      create: { id: `${workshop.id.slice(0, 8)}-0000-4000-8000-000000000001`, workshopId: workshop.id, name, active: true, pickupCapable },
    });
    technicians.push(technician);
  }

  const settings = [
    { workshopId: fullPickup.id, enabled: true, homeEnabled: true, emergencyEnabled: true, maxDistanceKm: 10, opensAt: "09:00", closesAt: "18:00" },
    { workshopId: homeOnly.id, enabled: true, homeEnabled: true, emergencyEnabled: false, maxDistanceKm: 5, opensAt: "10:00", closesAt: "17:00" },
    { workshopId: disabled.id, enabled: false, homeEnabled: false, emergencyEnabled: false, maxDistanceKm: 5, opensAt: null, closesAt: null },
  ];
  for (const data of settings) await prisma.pickupServiceSettings.upsert({ where: { workshopId: data.workshopId }, update: data, create: data });

  for (const [workshopId, locality] of [[fullPickup.id, "Indiranagar"], [fullPickup.id, "Domlur"], [homeOnly.id, "Domlur"]] as const) {
    await prisma.pickupArea.upsert({ where: { workshopId_locality: { workshopId, locality } }, update: {}, create: { workshopId, locality } });
  }

  const futureStart = new Date();
  futureStart.setDate(futureStart.getDate() + ((8 - futureStart.getDay()) % 7 || 7));
  futureStart.setHours(10, 0, 0, 0);
  const appointment = await prisma.appointment.upsert({
    where: { id: "00000000-0000-4000-8000-000000000101" },
    update: { startsAt: futureStart, endsAt: new Date(futureStart.getTime() + 90 * 60_000), status: AppointmentStatus.CONFIRMED },
    create: { id: "00000000-0000-4000-8000-000000000101", customerId: customer.id, workshopId: fullPickup.id, vehicleId: vehicle.id, serviceId: service.id, startsAt: futureStart, endsAt: new Date(futureStart.getTime() + 90 * 60_000), problem: "Sample appointment for development demonstration", status: AppointmentStatus.CONFIRMED },
  });

  const pickupTime = new Date(futureStart.getTime() + 3 * 60 * 60_000);
  const pickup = await prisma.pickupRequest.upsert({
    where: { id: "00000000-0000-4000-8000-000000000201" },
    update: { status: PickupStatus.ACCEPTED, scheduledAt: pickupTime },
    create: { id: "00000000-0000-4000-8000-000000000201", customerId: customer.id, workshopId: fullPickup.id, vehicleId: vehicle.id, type: PickupType.EMERGENCY, status: PickupStatus.ACCEPTED, address: "Fictional pickup address for seed data", locality: "Indiranagar", latitude: 12.9750, longitude: 77.6410, scheduledAt: pickupTime, note: "Fictional demonstration request" },
  });

  const jobs = [
    { id: "00000000-0000-4000-8000-000000000301", status: RepairStatus.INSPECTION, appointmentId: appointment.id, pickupRequestId: null, problem: "Sample inspection in progress" },
    { id: "00000000-0000-4000-8000-000000000302", status: RepairStatus.REPAIRING, appointmentId: null, pickupRequestId: pickup.id, problem: "Sample repair from pickup request" },
    { id: "00000000-0000-4000-8000-000000000303", status: RepairStatus.READY_FOR_PICKUP, appointmentId: null, pickupRequestId: null, problem: "Sample repair ready for collection" },
  ] as const;
  for (const [index, jobData] of jobs.entries()) {
    const job = await prisma.repairJob.upsert({
      where: { id: jobData.id },
      update: { status: jobData.status, problem: jobData.problem },
      create: { ...jobData, workshopId: fullPickup.id, customerId: customer.id, vehicleId: vehicle.id, technicianId: technicians[0]?.id ?? null, checkedInAt: new Date() },
    });
    await prisma.repairStatusHistory.deleteMany({ where: { repairId: job.id } });
    await prisma.repairStatusHistory.create({ data: { repairId: job.id, updatedBy: owner.id, previous: null, next: job.status, note: `Sample status history entry ${index + 1}` } });
  }

  console.info(`Seeded demo records. Shared development-only password: ${demoPassword}`);
}

main().catch((error: unknown) => {
  console.error("Demo seed failed:", error);
  process.exitCode = 1;
}).finally(async () => prisma.$disconnect());
