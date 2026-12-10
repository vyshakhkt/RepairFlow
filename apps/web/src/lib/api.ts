import axios from "axios";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? "/api",
  withCredentials: true,
});

export function csrfTokenFromCookie(): string | null {
  const item = document.cookie.split(";").map((value) => value.trim()).find((value) => value.startsWith("repairflow_csrf="));
  return item ? decodeURIComponent(item.slice("repairflow_csrf=".length)) : null;
}

api.interceptors.request.use((request) => {
  if (request.method && !["get", "head", "options"].includes(request.method.toLowerCase())) {
    const csrf = csrfTokenFromCookie();
    if (csrf) request.headers.set("x-csrf-token", csrf);
  }
  return request;
});
