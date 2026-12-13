-- CreateEnum
CREATE TYPE "Subject" AS ENUM ('POLITY', 'HISTORY');

-- CreateEnum
CREATE TYPE "StudyStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'NEEDS_REVISION');

-- CreateTable
CREATE TABLE "Topic" (
    "id" TEXT NOT NULL,
    "subject" "Subject" NOT NULL,
    "sourceNo" INTEGER NOT NULL,
    "topic" TEXT NOT NULL,
    "coverage" TEXT NOT NULL,
    "status" "StudyStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "confidence" INTEGER,
    "revision1" TIMESTAMP(3),
    "revision2" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Topic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyPlan" (
    "id" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "weekday" TEXT NOT NULL,
    "polityTopic" TEXT NOT NULL,
    "polityCoverage" TEXT NOT NULL,
    "historyTopic" TEXT NOT NULL,
    "historyCoverage" TEXT NOT NULL,
    "practiceTarget" TEXT NOT NULL,
    "status" "StudyStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "notes" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DailyPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Task" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "subject" "Subject",
    "dueDate" TIMESTAMP(3),
    "status" "StudyStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "notes" TEXT,
    "deleted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Task_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Topic_subject_status_idx" ON "Topic"("subject", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Topic_subject_sourceNo_key" ON "Topic"("subject", "sourceNo");

-- CreateIndex
CREATE UNIQUE INDEX "DailyPlan_day_key" ON "DailyPlan"("day");

-- CreateIndex
CREATE UNIQUE INDEX "DailyPlan_date_key" ON "DailyPlan"("date");

-- CreateIndex
CREATE INDEX "Task_status_dueDate_idx" ON "Task"("status", "dueDate");
