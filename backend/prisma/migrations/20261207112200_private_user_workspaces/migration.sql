-- DropIndex
DROP INDEX "DailyPlan_date_key";

-- DropIndex
DROP INDEX "DailyPlan_day_key";

-- DropIndex
DROP INDEX "GoogleSheet_spreadsheetId_key";

-- DropIndex
DROP INDEX "Task_status_dueDate_idx";

-- DropIndex
DROP INDEX "Topic_subject_sourceNo_key";

-- DropIndex
DROP INDEX "Topic_subject_status_idx";

-- AlterTable
ALTER TABLE "DailyPlan" ADD COLUMN "userId" TEXT;

-- AlterTable
ALTER TABLE "GoogleSheet" ADD COLUMN "userId" TEXT;

-- AlterTable
ALTER TABLE "Task" ADD COLUMN "userId" TEXT;

-- AlterTable
ALTER TABLE "Topic" ADD COLUMN "userId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "DailyPlan_userId_day_key" ON "DailyPlan"("userId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "DailyPlan_userId_date_key" ON "DailyPlan"("userId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "GoogleSheet_userId_spreadsheetId_key" ON "GoogleSheet"("userId", "spreadsheetId");

-- CreateIndex
CREATE INDEX "Task_userId_status_dueDate_idx" ON "Task"("userId", "status", "dueDate");

-- CreateIndex
CREATE INDEX "Topic_userId_subject_status_idx" ON "Topic"("userId", "subject", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Topic_userId_subject_sourceNo_key" ON "Topic"("userId", "subject", "sourceNo");

-- AddForeignKey
ALTER TABLE "Topic" ADD CONSTRAINT "Topic_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyPlan" ADD CONSTRAINT "DailyPlan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoogleSheet" ADD CONSTRAINT "GoogleSheet_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
