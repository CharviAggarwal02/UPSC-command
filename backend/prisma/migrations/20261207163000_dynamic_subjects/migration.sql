-- Store topic and task subjects as text so accounts can add their own.
ALTER TABLE "Topic"
  ALTER COLUMN "subject" TYPE TEXT USING "subject"::TEXT;

ALTER TABLE "Task"
  ALTER COLUMN "subject" TYPE TEXT USING "subject"::TEXT;

DROP TYPE "Subject";

CREATE TABLE "Subject" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "nameKey" TEXT NOT NULL,
  "isSystem" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Subject_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Subject_userId_key_key" ON "Subject"("userId", "key");
CREATE UNIQUE INDEX "Subject_userId_nameKey_key" ON "Subject"("userId", "nameKey");
CREATE INDEX "Subject_userId_name_idx" ON "Subject"("userId", "name");

INSERT INTO "Subject" ("id", "userId", "key", "name", "nameKey", "isSystem", "createdAt", "updatedAt")
SELECT CONCAT('builtin-', "id", '-POLITY'), "id", 'POLITY', 'Polity', 'polity', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "User";

INSERT INTO "Subject" ("id", "userId", "key", "name", "nameKey", "isSystem", "createdAt", "updatedAt")
SELECT CONCAT('builtin-', "id", '-HISTORY'), "id", 'HISTORY', 'History', 'history', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "User";

ALTER TABLE "Subject"
  ADD CONSTRAINT "Subject_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
