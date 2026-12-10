import { Router } from "express";
import { Prisma, VehicleType } from "@repairflow/database";
import { z } from "zod";
import { prisma } from "@repairflow/database";
import { requireAuth, requireCsrf, requireRole, requireTrustedOrigin, type AuthenticatedRequest } from "../middleware/auth.js";

export const customerRouter = Router();
const profileSchema = z.object({ fullName: z.string().trim().min(2).max(140), phone: z.string().trim().min(7).max(32).nullable().optional() }).strict();
const vehicleSchema = z.object({ type: z.nativeEnum(VehicleType), brand: z.string().trim().min(1).max(80), model: z.string().trim().min(1).max(100), registrationNumber: z.string().trim().min(2).max(32), fuelType: z.string().trim().min(1).max(32), details: z.string().trim().max(2000).optional() }).strict();

customerRouter.use(requireAuth, requireRole("CUSTOMER"));
customerRouter.get("/profile", async (request: AuthenticatedRequest, response, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: request.auth!.userId }, select: { id: true, email: true, fullName: true, phone: true, createdAt: true } });
    if (!user) return response.status(404).json({ error: "Profile not found." });
    response.json({ profile: user });
  } catch (error) { next(error); }
});

customerRouter.patch("/profile", requireTrustedOrigin, requireCsrf, async (request: AuthenticatedRequest, response, next) => {
  const parsed = profileSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ error: "Provide a valid name and phone number." });
  try {
    const profile = await prisma.user.update({ where: { id: request.auth!.userId }, data: { fullName: parsed.data.fullName, ...(parsed.data.phone !== undefined ? { phone: parsed.data.phone } : {}) }, select: { id: true, email: true, fullName: true, phone: true } });
    response.json({ profile });
  } catch (error) { next(error); }
});

customerRouter.get("/vehicles", async (request: AuthenticatedRequest, response, next) => {
  try {
    const vehicles = await prisma.vehicle.findMany({ where: { customerId: request.auth!.userId }, orderBy: { createdAt: "desc" } });
    response.json({ vehicles });
  } catch (error) { next(error); }
});

customerRouter.post("/vehicles", requireTrustedOrigin, requireCsrf, async (request: AuthenticatedRequest, response, next) => {
  const parsed = vehicleSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ error: "Vehicle details are invalid." });
  try {
    const vehicle = await prisma.vehicle.create({ data: { type: parsed.data.type, brand: parsed.data.brand, model: parsed.data.model, registrationNumber: parsed.data.registrationNumber, fuelType: parsed.data.fuelType, ...(parsed.data.details !== undefined ? { details: parsed.data.details } : {}), customerId: request.auth!.userId } });
    response.status(201).json({ vehicle });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return response.status(409).json({ error: "That registration number is already in your vehicle list." });
    next(error);
  }
});

customerRouter.patch("/vehicles/:id", requireTrustedOrigin, requireCsrf, async (request: AuthenticatedRequest, response, next) => {
  const parsed = vehicleSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ error: "Vehicle details are invalid." });
  const vehicleId = request.params.id;
  if (typeof vehicleId !== "string") return response.status(400).json({ error: "Vehicle ID is invalid." });
  try {
    const result = await prisma.vehicle.updateMany({ where: { id: vehicleId, customerId: request.auth!.userId }, data: { type: parsed.data.type, brand: parsed.data.brand, model: parsed.data.model, registrationNumber: parsed.data.registrationNumber, fuelType: parsed.data.fuelType, ...(parsed.data.details !== undefined ? { details: parsed.data.details } : {}) } });
    if (!result.count) return response.status(404).json({ error: "Vehicle not found." });
    const vehicle = await prisma.vehicle.findFirst({ where: { id: vehicleId, customerId: request.auth!.userId } });
    response.json({ vehicle });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return response.status(409).json({ error: "That registration number is already in your vehicle list." });
    next(error);
  }
});

customerRouter.delete("/vehicles/:id", requireTrustedOrigin, requireCsrf, async (request: AuthenticatedRequest, response, next) => {
  const vehicleId = request.params.id;
  if (typeof vehicleId !== "string") return response.status(400).json({ error: "Vehicle ID is invalid." });
  try {
    const result = await prisma.vehicle.deleteMany({ where: { id: vehicleId, customerId: request.auth!.userId } });
    if (!result.count) return response.status(404).json({ error: "Vehicle not found." });
    response.status(204).end();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") return response.status(409).json({ error: "This vehicle is linked to service history and cannot be removed." });
    next(error);
  }
});
