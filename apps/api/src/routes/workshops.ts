import { Router } from "express";
import { z } from "zod";
import { prisma } from "@repairflow/database";
import { AppointmentStatus, UserRole } from "@repairflow/database";
import { requireAuth, requireCsrf, requireRole, requireTrustedOrigin, type AuthenticatedRequest } from "../middleware/auth.js";

export const workshopRouter = Router();
const discoveryQuery = z.object({ q: z.string().trim().max(120).optional(), locality: z.string().trim().max(120).optional(), service: z.string().trim().max(120).optional() });

workshopRouter.get("/", async (request, response, next) => {
  const parsed = discoveryQuery.safeParse(request.query);
  if (!parsed.success) return response.status(400).json({ error: "Search filters are invalid." });
  const { q, locality, service } = parsed.data;
  try {
    const workshops = await prisma.workshop.findMany({
      where: {
        active: true,
        status: "APPROVED",
        ...(q ? { name: { contains: q, mode: "insensitive" } } : {}),
        ...(locality ? { locality: { contains: locality, mode: "insensitive" } } : {}),
        ...(service ? { services: { some: { active: true, name: { contains: service, mode: "insensitive" } } } } : {}),
      },
      select: { id: true, name: true, description: true, address: true, locality: true, latitude: true, longitude: true, phone: true, timezone: true, services: { where: { active: true }, select: { id: true, name: true, description: true, price: true, currency: true, durationMinutes: true }, orderBy: { name: "asc" } }, workingHours: { orderBy: { weekday: "asc" }, select: { weekday: true, opensAt: true, closesAt: true } }, pickupSettings: { select: { enabled: true, homeEnabled: true, emergencyEnabled: true, maxDistanceKm: true } } },
      orderBy: [{ locality: "asc" }, { name: "asc" }],
      take: 100,
    });
    response.json({ workshops });
  } catch (error) { next(error); }
});

const owner=Router();
owner.use(requireAuth,requireRole(UserRole.WORKSHOP_OWNER));
owner.get("/dashboard",async(req:AuthenticatedRequest,res,next)=>{const id=req.auth!.workshopId;if(!id)return res.status(404).json({error:"Workshop not found."});try{const today=new Date();const dayStart=new Date(today);dayStart.setHours(0,0,0,0);const dayEnd=new Date(dayStart.getTime()+86_400_000);const [totalAppointments,todayAppointments,pendingAppointments,activeRepairs,completedRepairs,pendingPickups,acceptedPickups,availableTechnicians]=await Promise.all([prisma.appointment.count({where:{workshopId:id}}),prisma.appointment.count({where:{workshopId:id,startsAt:{gte:dayStart,lt:dayEnd}}}),prisma.appointment.count({where:{workshopId:id,status:AppointmentStatus.PENDING}}),prisma.repairJob.count({where:{workshopId:id,status:{notIn:["COMPLETED","CANCELLED"]}}}),prisma.repairJob.count({where:{workshopId:id,status:"COMPLETED"}}),prisma.pickupRequest.count({where:{workshopId:id,status:"REQUESTED"}}),prisma.pickupRequest.count({where:{workshopId:id,status:{in:["ACCEPTED","TECHNICIAN_ASSIGNED","ON_THE_WAY","VEHICLE_PICKED_UP"]}}}),prisma.technician.count({where:{workshopId:id,active:true}})]);res.json({totalAppointments,todayAppointments,pendingAppointments,activeRepairs,completedRepairs,pendingPickups,acceptedPickups,availableTechnicians});}catch(e){next(e);}});
owner.get("/services",async(req:AuthenticatedRequest,res,next)=>{try{const services=await prisma.service.findMany({where:{workshopId:req.auth!.workshopId??""},orderBy:{name:"asc"}});res.json({services});}catch(e){next(e);}});
owner.post("/services",requireTrustedOrigin,requireCsrf,async(req:AuthenticatedRequest,res,next)=>{const p=z.object({name:z.string().trim().min(2).max(120),description:z.string().max(1500).default(""),price:z.number().nonnegative().nullable().optional(),durationMinutes:z.number().int().min(15).max(1440)}).safeParse(req.body);if(!p.success||!req.auth!.workshopId)return res.status(400).json({error:"Service details are invalid."});try{const service=await prisma.service.create({data:{name:p.data.name,description:p.data.description,durationMinutes:p.data.durationMinutes,workshopId:req.auth!.workshopId,...(p.data.price!==undefined?{price:p.data.price}:{})}});res.status(201).json({service});}catch(e){next(e);}});
owner.patch("/services/:id",requireTrustedOrigin,requireCsrf,async(req:AuthenticatedRequest,res,next)=>{const p=z.object({name:z.string().trim().min(2).max(120),description:z.string().max(1500),price:z.number().nonnegative().nullable(),durationMinutes:z.number().int().min(15).max(1440),active:z.boolean()}).safeParse(req.body);const id=req.params.id;if(!p.success||typeof id!=="string")return res.status(400).json({error:"Service update is invalid."});try{const result=await prisma.service.updateMany({where:{id,workshopId:req.auth!.workshopId??""},data:p.data});if(!result.count)return res.status(404).json({error:"Service not found."});res.json({updated:true});}catch(e){next(e);}});
owner.get("/hours",async(req:AuthenticatedRequest,res,next)=>{try{const workingHours=await prisma.workingHour.findMany({where:{workshopId:req.auth!.workshopId??""},orderBy:{weekday:"asc"}});res.json({workingHours});}catch(e){next(e);}});
owner.put("/hours",requireTrustedOrigin,requireCsrf,async(req:AuthenticatedRequest,res,next)=>{const p=z.array(z.object({weekday:z.number().int().min(0).max(6),opensAt:z.string().regex(/^\d{2}:\d{2}$/),closesAt:z.string().regex(/^\d{2}:\d{2}$/),appointmentCapacity:z.number().int().min(1).max(30)})).max(7).safeParse(req.body);if(!p.success||!req.auth!.workshopId)return res.status(400).json({error:"Working hours are invalid."});if(new Set(p.data.map(x=>x.weekday)).size!==p.data.length||p.data.some(x=>x.opensAt>=x.closesAt))return res.status(400).json({error:"Working days must be unique and closing must be after opening."});try{const hours=await prisma.$transaction(async tx=>{await tx.workingHour.deleteMany({where:{workshopId:req.auth!.workshopId!}});if(p.data.length)await tx.workingHour.createMany({data:p.data.map(h=>({...h,workshopId:req.auth!.workshopId!}))});return tx.workingHour.findMany({where:{workshopId:req.auth!.workshopId!},orderBy:{weekday:"asc"}});});res.json({workingHours:hours});}catch(e){next(e);}});
workshopRouter.use("/owner",owner);

export const notificationRouter=Router();
notificationRouter.use(requireAuth);
notificationRouter.get("/",async(req:AuthenticatedRequest,res,next)=>{try{const items=await prisma.notification.findMany({where:{userId:req.auth!.userId},orderBy:{createdAt:"desc"},take:100});res.json({notifications:items});}catch(e){next(e);}});
notificationRouter.post("/:id/read",requireTrustedOrigin,requireCsrf,async(req:AuthenticatedRequest,res,next)=>{const id=req.params.id;if(typeof id!=="string")return res.status(400).json({error:"Notification ID is invalid."});try{const updated=await prisma.notification.updateMany({where:{id,userId:req.auth!.userId},data:{readAt:new Date()}});if(!updated.count)return res.status(404).json({error:"Notification not found."});res.status(204).end();}catch(e){next(e);}});

workshopRouter.get("/:id", async (request, response, next) => {
  try {
    const workshop = await prisma.workshop.findFirst({
      where: { id: request.params.id, active: true, status: "APPROVED" },
      select: { id: true, name: true, description: true, address: true, locality: true, latitude: true, longitude: true, phone: true, timezone: true, services: { where: { active: true }, select: { id: true, name: true, description: true, price: true, currency: true, durationMinutes: true }, orderBy: { name: "asc" } }, workingHours: { orderBy: { weekday: "asc" }, select: { weekday: true, opensAt: true, closesAt: true } }, pickupSettings: { select: { enabled: true, homeEnabled: true, emergencyEnabled: true, maxDistanceKm: true } } },
    });
    if (!workshop) return response.status(404).json({ error: "Workshop not found." });
    response.json({ workshop });
  } catch (error) { next(error); }
});
