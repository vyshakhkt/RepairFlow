import { Router } from "express";
import { AppointmentStatus, Prisma, UserRole } from "@repairflow/database";
import { z } from "zod";
import { prisma } from "@repairflow/database";
import { requireAuth, requireCsrf, requireRole, requireTrustedOrigin, type AuthenticatedRequest } from "../middleware/auth.js";
import { hasConcurrentCapacity, localParts, timeMinutes, zonedTimeToUtc } from "../services/schedule.js";

export const appointmentRouter = Router();
const slotQuery = z.object({ workshopId: z.uuid(), serviceId: z.uuid(), date: z.iso.date() });
const bookingBody = z.object({ workshopId: z.uuid(), vehicleId: z.uuid(), serviceId: z.uuid(), date: z.iso.date(), time: z.string().regex(/^\d{2}:\d{2}$/), problem: z.string().trim().min(5).max(3000) });
const reserved: AppointmentStatus[] = [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED];

async function getSlotContext(workshopId: string, serviceId: string, date: string) {
  const workshop = await prisma.workshop.findFirst({ where: { id: workshopId, status: "APPROVED", active: true }, include: { services: { where: { id: serviceId, active: true } }, workingHours: true } });
  if (!workshop || workshop.services.length === 0) return null;
  const day = zonedTimeToUtc(date, "12:00", workshop.timezone);
  if (!day) return null;
  const weekday = localParts(day, workshop.timezone).weekday;
  const hours = workshop.workingHours.find((row) => row.weekday === weekday);
  if (!hours) return { workshop, service: workshop.services[0]!, hours: null };
  return { workshop, service: workshop.services[0]!, hours };
}

appointmentRouter.get("/slots", async (request, response, next) => {
  const parsed = slotQuery.safeParse(request.query);
  if (!parsed.success) return response.status(400).json({ error: "A valid service and date are required." });
  try {
    const context = await getSlotContext(parsed.data.workshopId, parsed.data.serviceId, parsed.data.date);
    if (!context) return response.status(404).json({ error: "Workshop or service not found." });
    if (!context.hours) return response.json({ date: parsed.data.date, timezone: context.workshop.timezone, slots: [] });
    const duration = context.service.durationMinutes;
    const opening = timeMinutes(context.hours.opensAt); const closing = timeMinutes(context.hours.closesAt);
    const dayStart = zonedTimeToUtc(parsed.data.date, context.hours.opensAt, context.workshop.timezone)!;
    const dayEnd = zonedTimeToUtc(parsed.data.date, context.hours.closesAt, context.workshop.timezone)!;
    const existing = await prisma.appointment.findMany({ where: { workshopId: context.workshop.id, status: { in: reserved }, startsAt: { lt: dayEnd }, endsAt: { gt: dayStart } }, select: { startsAt: true, endsAt: true } });
    const slots: string[] = [];
    for (let localStart = opening; localStart + duration <= closing; localStart += 30) {
      const hhmm = `${String(Math.floor(localStart / 60)).padStart(2,"0")}:${String(localStart % 60).padStart(2,"0")}`;
      const startsAt = zonedTimeToUtc(parsed.data.date, hhmm, context.workshop.timezone);
      const endsAt = zonedTimeToUtc(parsed.data.date, `${String(Math.floor((localStart + duration) / 60)).padStart(2,"0")}:${String((localStart + duration) % 60).padStart(2,"0")}`, context.workshop.timezone);
      if (startsAt && endsAt && startsAt > new Date() && hasConcurrentCapacity(startsAt, endsAt, existing, context.hours.appointmentCapacity)) slots.push(hhmm);
    }
    response.json({ date: parsed.data.date, timezone: context.workshop.timezone, durationMinutes: duration, capacity: context.hours.appointmentCapacity, slots });
  } catch (error) { next(error); }
});

appointmentRouter.post("/", requireAuth, requireRole(UserRole.CUSTOMER), requireTrustedOrigin, requireCsrf, async (request: AuthenticatedRequest, response, next) => {
  const parsed = bookingBody.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ error: "Booking details are invalid." });
  try {
    const context = await getSlotContext(parsed.data.workshopId, parsed.data.serviceId, parsed.data.date);
    if (!context || !context.hours) return response.status(400).json({ error: "Workshop is unavailable on that date." });
    const startsAt = zonedTimeToUtc(parsed.data.date, parsed.data.time, context.workshop.timezone);
    if (!startsAt) return response.status(400).json({ error: "That local appointment time is invalid." });
    const endsAt = new Date(startsAt.getTime() + context.service.durationMinutes * 60_000);
    const open = zonedTimeToUtc(parsed.data.date, context.hours.opensAt, context.workshop.timezone)!;
    const close = zonedTimeToUtc(parsed.data.date, context.hours.closesAt, context.workshop.timezone)!;
    if (startsAt < open || endsAt > close || startsAt <= new Date()) return response.status(409).json({ error: "Appointment is outside working hours or in the past." });
    const vehicle = await prisma.vehicle.findFirst({ where: { id: parsed.data.vehicleId, customerId: request.auth!.userId } });
    if (!vehicle) return response.status(404).json({ error: "Vehicle not found in your account." });
    const appointment = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${context.workshop.id}), hashtext(${parsed.data.date}))`;
      const overlaps = await tx.appointment.findMany({ where: { workshopId: context.workshop.id, status: { in: reserved }, startsAt: { lt: endsAt }, endsAt: { gt: startsAt } }, select: { startsAt: true, endsAt: true } });
      if (!hasConcurrentCapacity(startsAt, endsAt, overlaps, context.hours!.appointmentCapacity)) return null;
      const created = await tx.appointment.create({ data: { customerId: request.auth!.userId, workshopId: context.workshop.id, vehicleId: vehicle.id, serviceId: context.service.id, startsAt, endsAt, problem: parsed.data.problem, status: AppointmentStatus.PENDING }, include: { workshop: { select: { name: true } }, service: { select: { name: true } }, vehicle: { select: { brand: true, model: true, registrationNumber: true } } } }); await tx.notification.create({ data: { userId: context.workshop.ownerId, type: "NEW_APPOINTMENT", title: "New appointment request", body: `A customer requested ${context.service.name}.` } }); return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (!appointment) return response.status(409).json({ error: "That slot has just filled. Choose another time." });
    response.status(201).json({ appointment });
  } catch (error) { next(error); }
});

appointmentRouter.get("/mine", requireAuth, requireRole(UserRole.CUSTOMER), async (request: AuthenticatedRequest, response, next) => {
  try { const appointments = await prisma.appointment.findMany({ where: { customerId: request.auth!.userId }, include: { workshop: { select: { id: true, name: true, locality: true, timezone: true } }, service: { select: { id: true, name: true, durationMinutes: true } }, vehicle: { select: { brand: true, model: true, registrationNumber: true } } }, orderBy: { startsAt: "desc" } }); response.json({ appointments }); } catch (error) { next(error); }
});

appointmentRouter.post("/:id/cancel", requireAuth, requireRole(UserRole.CUSTOMER), requireTrustedOrigin, requireCsrf, async (request: AuthenticatedRequest, response, next) => {
  const id = request.params.id; if (typeof id !== "string") return response.status(400).json({ error: "Appointment ID is invalid." });
  try { const updated = await prisma.appointment.updateMany({ where: { id, customerId: request.auth!.userId, status: { in: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED] }, startsAt: { gt: new Date() } }, data: { status: AppointmentStatus.CANCELLED } }); if (!updated.count) return response.status(404).json({ error: "Upcoming appointment not found." }); response.status(204).end(); } catch (error) { next(error); }
});

appointmentRouter.post("/:id/reschedule-request", requireAuth, requireRole(UserRole.CUSTOMER), requireTrustedOrigin, requireCsrf, async (request: AuthenticatedRequest, response, next) => {
  const id=request.params.id;const body=z.object({date:z.iso.date(),time:z.string().regex(/^\d{2}:\d{2}$/)}).safeParse(request.body);if(typeof id!=="string"||!body.success)return response.status(400).json({error:"Reschedule date and time are invalid."});
  try{const appointment=await prisma.appointment.findFirst({where:{id,customerId:request.auth!.userId,status:{in:[AppointmentStatus.PENDING,AppointmentStatus.CONFIRMED]},startsAt:{gt:new Date()}},include:{service:{select:{durationMinutes:true}},workshop:{select:{ownerId:true,timezone:true}}}});if(!appointment)return response.status(404).json({error:"Upcoming appointment not found."});const requestedStartsAt=zonedTimeToUtc(body.data.date,body.data.time,appointment.workshop.timezone);if(!requestedStartsAt||requestedStartsAt<=new Date())return response.status(400).json({error:"Requested time must be valid and in the future."});const requestedEndsAt=new Date(requestedStartsAt.getTime()+appointment.service.durationMinutes*60_000);const context=await getSlotContext(appointment.workshopId,appointment.serviceId,body.data.date);if(!context?.hours)return response.status(409).json({error:"Workshop is closed on that date."});const open=zonedTimeToUtc(body.data.date,context.hours.opensAt,context.workshop.timezone)!;const close=zonedTimeToUtc(body.data.date,context.hours.closesAt,context.workshop.timezone)!;if(requestedStartsAt<open||requestedEndsAt>close)return response.status(409).json({error:"Requested time is outside working hours."});await prisma.$transaction(async tx=>{await tx.appointment.update({where:{id},data:{requestedStartsAt,requestedEndsAt}});await tx.notification.create({data:{userId:appointment.workshop.ownerId,type:"RESCHEDULE_REQUEST",title:"Appointment reschedule requested",body:"A customer requested a different appointment time."}})});response.json({requestedStartsAt,requestedEndsAt,status:"PENDING_WORKSHOP_REVIEW"});}catch(error){next(error);}
});

appointmentRouter.get("/owner", requireAuth, requireRole(UserRole.WORKSHOP_OWNER), async (request: AuthenticatedRequest, response, next) => {
  if (!request.auth!.workshopId) return response.status(404).json({ error: "Workshop not found." });
  try { const appointments = await prisma.appointment.findMany({ where: { workshopId: request.auth!.workshopId }, include: { customer: { select: { fullName: true, phone: true } }, vehicle: { select: { brand: true, model: true, registrationNumber: true } }, service: { select: { name: true } } }, orderBy: { startsAt: "asc" } }); response.json({ appointments }); } catch (error) { next(error); }
});

appointmentRouter.patch("/:id/reschedule-decision",requireAuth,requireRole(UserRole.WORKSHOP_OWNER),requireTrustedOrigin,requireCsrf,async(request:AuthenticatedRequest,response,next)=>{const id=request.params.id;const body=z.object({accept:z.boolean()}).safeParse(request.body);if(typeof id!=="string"||!body.success||!request.auth!.workshopId)return response.status(400).json({error:"Reschedule decision is invalid."});try{const appt=await prisma.appointment.findFirst({where:{id,workshopId:request.auth!.workshopId,requestedStartsAt:{not:null}},include:{workshop:{select:{ownerId:true,timezone:true}}}});if(!appt||!appt.requestedStartsAt||!appt.requestedEndsAt)return response.status(404).json({error:"Reschedule request not found."});let newStart=appt.startsAt,newEnd=appt.endsAt;await prisma.$transaction(async tx=>{if(body.data.accept){const date=localParts(appt.requestedStartsAt!,appt.workshop.timezone).date;await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${appt.workshopId}), hashtext(${date}))`;const overlaps=await tx.appointment.findMany({where:{id:{not:id},workshopId:appt.workshopId,status:{in:reserved},startsAt:{lt:appt.requestedEndsAt!},endsAt:{gt:appt.requestedStartsAt!}},select:{startsAt:true,endsAt:true}});const hour=await tx.workingHour.findFirst({where:{workshopId:appt.workshopId,weekday:localParts(appt.requestedStartsAt!,appt.workshop.timezone).weekday}});if(!hour||!hasConcurrentCapacity(appt.requestedStartsAt!,appt.requestedEndsAt!,overlaps,hour.appointmentCapacity))throw new Error("RESCHEDULE_SLOT_UNAVAILABLE");newStart=appt.requestedStartsAt!;newEnd=appt.requestedEndsAt!;await tx.appointment.update({where:{id},data:{startsAt:newStart,endsAt:newEnd,status:appt.status,requestedStartsAt:null,requestedEndsAt:null}});}else await tx.appointment.update({where:{id},data:{requestedStartsAt:null,requestedEndsAt:null}});await tx.notification.create({data:{userId:appt.customerId,type:body.data.accept?"RESCHEDULE_ACCEPTED":"RESCHEDULE_REJECTED",title:body.data.accept?"New appointment time accepted":"Reschedule request declined",body:body.data.accept?"Your appointment has been moved to the requested time.":"The workshop could not move your appointment."}})});response.json({accepted:body.data.accept,startsAt:newStart,endsAt:newEnd});}catch(error){if(error instanceof Error&&error.message==="RESCHEDULE_SLOT_UNAVAILABLE")return response.status(409).json({error:"The requested slot is no longer available."});next(error);}});

appointmentRouter.patch("/:id/decision", requireAuth, requireRole(UserRole.WORKSHOP_OWNER), requireTrustedOrigin, requireCsrf, async (request: AuthenticatedRequest, response, next) => {
  const body = z.object({ decision: z.enum(["CONFIRMED", "REJECTED"]) }).safeParse(request.body); const id = request.params.id;
  if (!body.success || typeof id !== "string" || !request.auth!.workshopId) return response.status(400).json({ error: "Booking decision is invalid." });
  try { const appointment = await prisma.appointment.findFirst({ where: { id, workshopId: request.auth!.workshopId, status: AppointmentStatus.PENDING } }); if (!appointment) return response.status(404).json({ error: "Pending appointment not found." }); await prisma.$transaction(async tx => { await tx.appointment.update({ where: { id }, data: { status: body.data.decision } }); await tx.notification.create({ data: { userId: appointment.customerId, type: `APPOINTMENT_${body.data.decision}`, title: body.data.decision === "CONFIRMED" ? "Appointment confirmed" : "Appointment declined", body: body.data.decision === "CONFIRMED" ? "The workshop confirmed your appointment." : "The workshop could not accept your appointment." } }); }); response.json({ status: body.data.decision }); } catch (error) { next(error); }
});
