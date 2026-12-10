import { randomBytes } from "node:crypto";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { Response } from "express";
import { z } from "zod";
import { hashPassword, Prisma, prisma, UserRole, verifyPassword, WorkshopStatus } from "@repairflow/database";
import { clearSessionCookies, CSRF_COOKIE, readCookie, setSessionCookies, SESSION_COOKIE } from "../lib/cookies.js";
import { env } from "../lib/env.js";
import { hashToken, requireAuth, requireCsrf, requireTrustedOrigin, type AuthenticatedRequest } from "../middleware/auth.js";

export const authRouter = Router();
const credentials = z.object({ email: z.email().max(320).transform((value) => value.trim().toLowerCase()), password: z.string().min(12).max(128) });
const customerRegistration = credentials.extend({ fullName: z.string().trim().min(2).max(140), phone: z.string().trim().min(7).max(32).optional() });
const workshopRegistration = customerRegistration.extend({
  workshopName: z.string().trim().min(2).max(180),
  workshopDescription: z.string().trim().min(10).max(2000),
  address: z.string().trim().min(5).max(300),
  locality: z.string().trim().min(2).max(120),
  workshopPhone: z.string().trim().min(7).max(32),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});
const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false, message: { error: "Too many authentication attempts. Try again later." } });
const safeUser = (user: { id: string; email: string; fullName: string; phone: string | null; role: import("@repairflow/database").UserRoleType; ownedWorkshop?: { id: string; name: string; status: WorkshopStatus } | null }) => ({ id: user.id, email: user.email, fullName: user.fullName, phone: user.phone, role: user.role, workshop: user.ownedWorkshop ? { id: user.ownedWorkshop.id, name: user.ownedWorkshop.name, status: user.ownedWorkshop.status } : null });

function validateBody<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> | null {
  const parsed = schema.safeParse(body);
  return parsed.success ? parsed.data : null;
}

async function createSession(userId: string, response: Response): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const csrfToken = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + env.SESSION_TTL_DAYS * 86_400_000);
  await prisma.session.create({ data: { userId, tokenHash: hashToken(token), expiresAt } });
  setSessionCookies(response, token, csrfToken);
  return csrfToken;
}

authRouter.use(authLimiter);
authRouter.post("/register/customer", requireTrustedOrigin, async (request, response, next) => {
  const data = validateBody(customerRegistration, request.body);
  if (!data) return response.status(400).json({ error: "Invalid registration details." });
  try {
    const passwordHash = await hashPassword(data.password);
    const user = await prisma.user.create({ data: { email: data.email, passwordHash, fullName: data.fullName, ...(data.phone ? { phone: data.phone } : {}), role: UserRole.CUSTOMER } });
    const csrfToken = await createSession(user.id, response);
    response.status(201).json({ user: safeUser(user), csrfToken });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return response.status(409).json({ error: "An account with that email already exists." });
    next(error);
  }
});

authRouter.post("/register/workshop", requireTrustedOrigin, async (request, response, next) => {
  const data = validateBody(workshopRegistration, request.body);
  if (!data) return response.status(400).json({ error: "Invalid workshop registration details." });
  if ((data.latitude === undefined) !== (data.longitude === undefined)) return response.status(400).json({ error: "Provide both coordinates or neither." });
  try {
    const passwordHash = await hashPassword(data.password);
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({ data: { email: data.email, passwordHash, fullName: data.fullName, ...(data.phone ? { phone: data.phone } : {}), role: UserRole.WORKSHOP_OWNER } });
      await tx.workshop.create({ data: { ownerId: created.id, name: data.workshopName, description: data.workshopDescription, address: data.address, locality: data.locality, phone: data.workshopPhone, ...(data.latitude !== undefined && data.longitude !== undefined ? { latitude: data.latitude, longitude: data.longitude } : {}), status: WorkshopStatus.PENDING, pickupSettings: { create: { enabled: false, homeEnabled: false, emergencyEnabled: false } } } });
      return tx.user.findUniqueOrThrow({ where: { id: created.id }, include: { ownedWorkshop: true } });
    });
    const csrfToken = await createSession(user.id, response);
    response.status(201).json({ user: safeUser(user), csrfToken });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return response.status(409).json({ error: "An account or workshop with those details already exists." });
    next(error);
  }
});

authRouter.post("/login", requireTrustedOrigin, async (request, response, next) => {
  const data = validateBody(credentials, request.body);
  if (!data) return response.status(400).json({ error: "Enter a valid email and password." });
  try {
    const user = await prisma.user.findUnique({ where: { email: data.email }, include: { ownedWorkshop: true } });
    if (!user || !user.active || !(await verifyPassword(data.password, user.passwordHash))) return response.status(401).json({ error: "Email or password is incorrect." });
    const csrfToken = await createSession(user.id, response);
    response.json({ user: safeUser(user), csrfToken });
  } catch (error) { next(error); }
});

authRouter.post("/logout", requireTrustedOrigin, requireAuth, requireCsrf, async (request, response, next) => {
  try {
    const token = readCookie(request, SESSION_COOKIE);
    if (token) await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
    clearSessionCookies(response);
    response.status(204).end();
  } catch (error) { next(error); }
});

authRouter.get("/me", requireAuth, async (request: AuthenticatedRequest, response, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: request.auth!.userId }, include: { ownedWorkshop: true } });
    if (!user) return response.status(401).json({ error: "Authentication required." });
    response.json({ user: safeUser(user), csrfToken: readCookie(request, CSRF_COOKIE) ?? null });
  } catch (error) { next(error); }
});
