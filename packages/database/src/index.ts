import { PrismaClient } from "@prisma/client";
import { compare, hash } from "bcryptjs";
export { AppointmentStatus, PickupStatus, PickupType, Prisma, RepairStatus, UserRole, VehicleType, WorkshopStatus } from "@prisma/client";
export type { UserRole as UserRoleType } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { repairFlowPrisma?: PrismaClient };

export const prisma = globalForPrisma.repairFlowPrisma ?? new PrismaClient();
export const hashPassword = (password: string) => hash(password, 12);
export const verifyPassword = (password: string, passwordHash: string) => compare(password, passwordHash);

if (process.env.NODE_ENV !== "production") globalForPrisma.repairFlowPrisma = prisma;
