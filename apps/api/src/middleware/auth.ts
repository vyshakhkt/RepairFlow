import { createHash } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import type { UserRoleType } from "@repairflow/database";
import { prisma } from "@repairflow/database";
import { CSRF_COOKIE, readCookie, SESSION_COOKIE } from "../lib/cookies.js";
import { env } from "../lib/env.js";

export type AuthenticatedRequest = Request & { auth?: { userId: string; role: UserRoleType; email: string; fullName: string; workshopId: string | null } };
export const hashToken = (value: string) => createHash("sha256").update(value).digest("hex");

export async function requireAuth(request: AuthenticatedRequest, response: Response, next: NextFunction) {
  try {
    const token = readCookie(request, SESSION_COOKIE);
    if (!token) return response.status(401).json({ error: "Authentication required." });
    const session = await prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: { include: { ownedWorkshop: { select: { id: true } } } } },
    });
    if (!session || session.expiresAt <= new Date() || !session.user.active) {
      if (session) await prisma.session.delete({ where: { id: session.id } });
      return response.status(401).json({ error: "Authentication required." });
    }
    request.auth = { userId: session.user.id, role: session.user.role, email: session.user.email, fullName: session.user.fullName, workshopId: session.user.ownedWorkshop?.id ?? null };
    next();
  } catch (error) {
    next(error);
  }
}

export function requireRole(...roles: UserRoleType[]) {
  return (request: AuthenticatedRequest, response: Response, next: NextFunction) => {
    if (!request.auth) return response.status(401).json({ error: "Authentication required." });
    if (!roles.includes(request.auth.role)) return response.status(403).json({ error: "You are not allowed to perform this action." });
    next();
  };
}

export function requireTrustedOrigin(request: Request, response: Response, next: NextFunction) {
  const origin = request.get("origin");
  if (origin !== env.WEB_ORIGIN) return response.status(403).json({ error: "Request origin is not allowed." });
  next();
}

export function requireCsrf(request: Request, response: Response, next: NextFunction) {
  const cookie = readCookie(request, CSRF_COOKIE);
  const header = request.get("x-csrf-token");
  if (!cookie || !header || cookie.length !== header.length || cookie !== header) return response.status(403).json({ error: "CSRF validation failed." });
  next();
}
