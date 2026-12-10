import "dotenv/config";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./lib/env.js";
import { authRouter } from "./routes/auth.js";
import { customerRouter } from "./routes/customer.js";
import { workshopRouter } from "./routes/workshops.js";
import { appointmentRouter } from "./routes/appointments.js";
import { pickupRouter } from "./routes/pickups.js";
import { repairRouter } from "./routes/repairs.js";
import { adminRouter } from "./routes/admin.js";
import { notificationRouter } from "./routes/workshops.js";

const app = express();
app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: env.WEB_ORIGIN, credentials: true }));
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_request, response) => {
  response.json({ status: "ok", service: "repairflow-api" });
});

app.use("/api/auth", authRouter);
app.use("/api/customer", customerRouter);
app.use("/api/workshops", workshopRouter);
app.use("/api/appointments", appointmentRouter);
app.use("/api/pickups", pickupRouter);
app.use("/api/repairs", repairRouter);
app.use("/api/admin", adminRouter);
app.use("/api/notifications", notificationRouter);

app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
  if (error instanceof SyntaxError) return response.status(400).json({ error: "Request body is invalid JSON." });
  console.error("Unhandled API error:", error);
  response.status(500).json({ error: "The request could not be completed." });
});

app.listen(env.API_PORT, () => {
  console.info(`RepairFlow API listening on port ${env.API_PORT}`);
});
