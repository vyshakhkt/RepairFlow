import type { Request, Response } from "express";
import { env } from "./env.js";

export const SESSION_COOKIE = "repairflow_session";
export const CSRF_COOKIE = "repairflow_csrf";
const cookieBase = `Path=/; SameSite=Strict${env.COOKIE_SECURE ? "; Secure" : ""}`;

export function readCookie(request: Request, name: string): string | undefined {
  const prefix = `${name}=`;
  return request.headers.cookie?.split(";").map((part) => part.trim()).find((part) => part.startsWith(prefix))?.slice(prefix.length);
}

export function setSessionCookies(response: Response, sessionToken: string, csrfToken: string): void {
  const expires = new Date(Date.now() + env.SESSION_TTL_DAYS * 86_400_000).toUTCString();
  response.append("Set-Cookie", `${SESSION_COOKIE}=${sessionToken}; ${cookieBase}; HttpOnly; Expires=${expires}`);
  response.append("Set-Cookie", `${CSRF_COOKIE}=${csrfToken}; ${cookieBase}; Expires=${expires}`);
}

export function clearSessionCookies(response: Response): void {
  response.append("Set-Cookie", `${SESSION_COOKIE}=; ${cookieBase}; HttpOnly; Max-Age=0`);
  response.append("Set-Cookie", `${CSRF_COOKIE}=; ${cookieBase}; Max-Age=0`);
}
