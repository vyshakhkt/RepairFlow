-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('CUSTOMER', 'WORKSHOP_OWNER', 'ADMIN');

-- CreateEnum
CREATE TYPE "WorkshopStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "AppointmentStatus" AS ENUM ('PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "PickupType" AS ENUM ('HOME', 'EMERGENCY');

-- CreateEnum
CREATE TYPE "PickupStatus" AS ENUM ('REQUESTED', 'ACCEPTED', 'TECHNICIAN_ASSIGNED', 'ON_THE_WAY', 'VEHICLE_PICKED_UP', 'REACHED_WORKSHOP', 'COMPLETED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RepairStatus" AS ENUM ('BOOKING_CONFIRMED', 'CHECKED_IN', 'INSPECTION', 'REPAIRING', 'WAITING_FOR_PARTS', 'READY_FOR_PICKUP', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "VehicleType" AS ENUM ('TWO_WHEELER', 'FOUR_WHEELER');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(320) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "full_name" VARCHAR(140) NOT NULL,
    "phone" VARCHAR(32),
    "role" "UserRole" NOT NULL DEFAULT 'CUSTOMER',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workshops" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "description" TEXT NOT NULL,
    "address" VARCHAR(300) NOT NULL,
    "locality" VARCHAR(120) NOT NULL,
    "latitude" DECIMAL(9,6),
    "longitude" DECIMAL(9,6),
    "phone" VARCHAR(32) NOT NULL,
    "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
    "status" "WorkshopStatus" NOT NULL DEFAULT 'PENDING',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "workshops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicles" (
    "id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "type" "VehicleType" NOT NULL,
    "brand" VARCHAR(80) NOT NULL,
    "model" VARCHAR(100) NOT NULL,
    "registration_number" VARCHAR(32) NOT NULL,
    "fuel_type" VARCHAR(32) NOT NULL,
    "details" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "services" (
    "id" UUID NOT NULL,
    "workshop_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "price" DECIMAL(10,2),
    "currency" CHAR(3) NOT NULL DEFAULT 'INR',
    "duration_minutes" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "working_hours" (
    "id" UUID NOT NULL,
    "workshop_id" UUID NOT NULL,
    "weekday" INTEGER NOT NULL,
    "opens_at" VARCHAR(5) NOT NULL,
    "closes_at" VARCHAR(5) NOT NULL,
    "appointment_capacity" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "working_hours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "technicians" (
    "id" UUID NOT NULL,
    "workshop_id" UUID NOT NULL,
    "name" VARCHAR(140) NOT NULL,
    "phone" VARCHAR(32),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "pickup_capable" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "technicians_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "technician_availability" (
    "id" UUID NOT NULL,
    "technician_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ NOT NULL,
    "ends_at" TIMESTAMPTZ NOT NULL,
    "available" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "technician_availability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointments" (
    "id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "workshop_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "service_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ NOT NULL,
    "ends_at" TIMESTAMPTZ NOT NULL,
    "problem" TEXT NOT NULL,
    "status" "AppointmentStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appointments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pickup_service_settings" (
    "id" UUID NOT NULL,
    "workshop_id" UUID NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "home_enabled" BOOLEAN NOT NULL DEFAULT false,
    "emergency_enabled" BOOLEAN NOT NULL DEFAULT false,
    "max_distance_km" DECIMAL(7,2) NOT NULL DEFAULT 5,
    "opens_at" VARCHAR(5),
    "closes_at" VARCHAR(5),

    CONSTRAINT "pickup_service_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pickup_areas" (
    "id" UUID NOT NULL,
    "workshop_id" UUID NOT NULL,
    "locality" VARCHAR(120) NOT NULL,

    CONSTRAINT "pickup_areas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pickup_requests" (
    "id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "workshop_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "technician_id" UUID,
    "type" "PickupType" NOT NULL,
    "status" "PickupStatus" NOT NULL DEFAULT 'REQUESTED',
    "address" VARCHAR(400) NOT NULL,
    "locality" VARCHAR(120) NOT NULL,
    "latitude" DECIMAL(9,6),
    "longitude" DECIMAL(9,6),
    "requested_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "scheduled_at" TIMESTAMPTZ NOT NULL,
    "note" TEXT,

    CONSTRAINT "pickup_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "repair_jobs" (
    "id" UUID NOT NULL,
    "workshop_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "appointment_id" UUID,
    "pickup_request_id" UUID,
    "technician_id" UUID,
    "problem" TEXT NOT NULL,
    "status" "RepairStatus" NOT NULL DEFAULT 'BOOKING_CONFIRMED',
    "checked_in_at" TIMESTAMPTZ,
    "completed_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "repair_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "repair_status_history" (
    "id" UUID NOT NULL,
    "repair_id" UUID NOT NULL,
    "updated_by" UUID NOT NULL,
    "previous_status" "RepairStatus",
    "new_status" "RepairStatus" NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "repair_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" VARCHAR(64) NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "body" VARCHAR(500) NOT NULL,
    "read_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_role_active_idx" ON "users"("role", "active");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_expires_at_idx" ON "sessions"("user_id", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "workshops_owner_id_key" ON "workshops"("owner_id");

-- CreateIndex
CREATE INDEX "workshops_status_active_locality_name_idx" ON "workshops"("status", "active", "locality", "name");

-- CreateIndex
CREATE INDEX "vehicles_customer_id_idx" ON "vehicles"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "vehicles_customer_id_registration_number_key" ON "vehicles"("customer_id", "registration_number");

-- CreateIndex
CREATE INDEX "services_workshop_id_active_idx" ON "services"("workshop_id", "active");

-- CreateIndex
CREATE UNIQUE INDEX "services_workshop_id_name_key" ON "services"("workshop_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "working_hours_workshop_id_weekday_key" ON "working_hours"("workshop_id", "weekday");

-- CreateIndex
CREATE INDEX "technicians_workshop_id_active_pickup_capable_idx" ON "technicians"("workshop_id", "active", "pickup_capable");

-- CreateIndex
CREATE INDEX "technician_availability_technician_id_starts_at_ends_at_idx" ON "technician_availability"("technician_id", "starts_at", "ends_at");

-- CreateIndex
CREATE INDEX "appointments_workshop_id_starts_at_ends_at_status_idx" ON "appointments"("workshop_id", "starts_at", "ends_at", "status");

-- CreateIndex
CREATE INDEX "appointments_customer_id_starts_at_idx" ON "appointments"("customer_id", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "pickup_service_settings_workshop_id_key" ON "pickup_service_settings"("workshop_id");

-- CreateIndex
CREATE INDEX "pickup_areas_locality_idx" ON "pickup_areas"("locality");

-- CreateIndex
CREATE UNIQUE INDEX "pickup_areas_workshop_id_locality_key" ON "pickup_areas"("workshop_id", "locality");

-- CreateIndex
CREATE INDEX "pickup_requests_customer_id_requested_at_idx" ON "pickup_requests"("customer_id", "requested_at");

-- CreateIndex
CREATE INDEX "pickup_requests_workshop_id_status_scheduled_at_idx" ON "pickup_requests"("workshop_id", "status", "scheduled_at");

-- CreateIndex
CREATE INDEX "pickup_requests_technician_id_status_scheduled_at_idx" ON "pickup_requests"("technician_id", "status", "scheduled_at");

-- CreateIndex
CREATE UNIQUE INDEX "repair_jobs_appointment_id_key" ON "repair_jobs"("appointment_id");

-- CreateIndex
CREATE UNIQUE INDEX "repair_jobs_pickup_request_id_key" ON "repair_jobs"("pickup_request_id");

-- CreateIndex
CREATE INDEX "repair_jobs_workshop_id_status_created_at_idx" ON "repair_jobs"("workshop_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "repair_jobs_customer_id_created_at_idx" ON "repair_jobs"("customer_id", "created_at");

-- CreateIndex
CREATE INDEX "repair_status_history_repair_id_created_at_idx" ON "repair_status_history"("repair_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_created_at_idx" ON "notifications"("user_id", "read_at", "created_at");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workshops" ADD CONSTRAINT "workshops_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "services" ADD CONSTRAINT "services_workshop_id_fkey" FOREIGN KEY ("workshop_id") REFERENCES "workshops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "working_hours" ADD CONSTRAINT "working_hours_workshop_id_fkey" FOREIGN KEY ("workshop_id") REFERENCES "workshops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "technicians" ADD CONSTRAINT "technicians_workshop_id_fkey" FOREIGN KEY ("workshop_id") REFERENCES "workshops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "technician_availability" ADD CONSTRAINT "technician_availability_technician_id_fkey" FOREIGN KEY ("technician_id") REFERENCES "technicians"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_workshop_id_fkey" FOREIGN KEY ("workshop_id") REFERENCES "workshops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_service_settings" ADD CONSTRAINT "pickup_service_settings_workshop_id_fkey" FOREIGN KEY ("workshop_id") REFERENCES "workshops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_areas" ADD CONSTRAINT "pickup_areas_workshop_id_fkey" FOREIGN KEY ("workshop_id") REFERENCES "workshops"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_requests" ADD CONSTRAINT "pickup_requests_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_requests" ADD CONSTRAINT "pickup_requests_workshop_id_fkey" FOREIGN KEY ("workshop_id") REFERENCES "workshops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_requests" ADD CONSTRAINT "pickup_requests_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_requests" ADD CONSTRAINT "pickup_requests_technician_id_fkey" FOREIGN KEY ("technician_id") REFERENCES "technicians"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "repair_jobs" ADD CONSTRAINT "repair_jobs_workshop_id_fkey" FOREIGN KEY ("workshop_id") REFERENCES "workshops"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "repair_jobs" ADD CONSTRAINT "repair_jobs_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "repair_jobs" ADD CONSTRAINT "repair_jobs_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "repair_jobs" ADD CONSTRAINT "repair_jobs_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "repair_jobs" ADD CONSTRAINT "repair_jobs_pickup_request_id_fkey" FOREIGN KEY ("pickup_request_id") REFERENCES "pickup_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "repair_jobs" ADD CONSTRAINT "repair_jobs_technician_id_fkey" FOREIGN KEY ("technician_id") REFERENCES "technicians"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "repair_status_history" ADD CONSTRAINT "repair_status_history_repair_id_fkey" FOREIGN KEY ("repair_id") REFERENCES "repair_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "repair_status_history" ADD CONSTRAINT "repair_status_history_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Domain constraints not expressible in the Prisma schema DSL.
ALTER TABLE "working_hours"
  ADD CONSTRAINT "working_hours_weekday_range" CHECK ("weekday" BETWEEN 0 AND 6),
  ADD CONSTRAINT "working_hours_valid_interval" CHECK ("opens_at" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "closes_at" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "opens_at" < "closes_at"),
  ADD CONSTRAINT "working_hours_capacity_positive" CHECK ("appointment_capacity" > 0);

ALTER TABLE "services"
  ADD CONSTRAINT "services_duration_positive" CHECK ("duration_minutes" > 0),
  ADD CONSTRAINT "services_price_nonnegative" CHECK ("price" IS NULL OR "price" >= 0);

ALTER TABLE "workshops"
  ADD CONSTRAINT "workshops_latitude_range" CHECK ("latitude" IS NULL OR "latitude" BETWEEN -90 AND 90),
  ADD CONSTRAINT "workshops_longitude_range" CHECK ("longitude" IS NULL OR "longitude" BETWEEN -180 AND 180);

ALTER TABLE "pickup_service_settings"
  ADD CONSTRAINT "pickup_distance_positive" CHECK ("max_distance_km" > 0),
  ADD CONSTRAINT "pickup_hours_pair" CHECK (("opens_at" IS NULL) = ("closes_at" IS NULL));

ALTER TABLE "appointments"
  ADD CONSTRAINT "appointments_valid_interval" CHECK ("ends_at" > "starts_at");

ALTER TABLE "technician_availability"
  ADD CONSTRAINT "technician_availability_valid_interval" CHECK ("ends_at" > "starts_at");

ALTER TABLE "pickup_requests"
  ADD CONSTRAINT "pickup_requests_latitude_range" CHECK ("latitude" IS NULL OR "latitude" BETWEEN -90 AND 90),
  ADD CONSTRAINT "pickup_requests_longitude_range" CHECK ("longitude" IS NULL OR "longitude" BETWEEN -180 AND 180);

ALTER TABLE "repair_jobs"
  ADD CONSTRAINT "repair_jobs_single_origin" CHECK (NOT ("appointment_id" IS NOT NULL AND "pickup_request_id" IS NOT NULL));
