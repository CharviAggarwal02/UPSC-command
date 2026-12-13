import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Prisma, StudyStatus } from "@prisma/client";
import { prisma } from "./db";

type SeedTopic = {
  sourceNo: number;
  subject: string;
  topic: string;
  coverage: string;
  status: string;
  confidence?: number | null;
};
type SeedPlan = {
  day: number;
  date: string;
  weekday: string;
  polityTopic: string;
  polityCoverage: string;
  historyTopic: string;
  historyCoverage: string;
  practiceTarget: string;
  status: string;
  notes?: string | null;
};
type TrackerSeed = { topics: SeedTopic[]; dailyPlans: SeedPlan[] };

const statusMap: Record<string, StudyStatus> = {
  "Not Started": "NOT_STARTED",
  "In Progress": "IN_PROGRESS",
  Completed: "COMPLETED",
  "Needs Revision": "NEEDS_REVISION",
  NOT_STARTED: "NOT_STARTED",
};

function readTrackerSeed(): TrackerSeed {
  const path = join(__dirname, "../../data/tracker-seed.json");
  return JSON.parse(readFileSync(path, "utf8")) as TrackerSeed;
}

export async function createWorkspace(tx: Prisma.TransactionClient, userId: string) {
  const seed = readTrackerSeed();
  await tx.subject.createMany({
    data: [
      { userId, key: "POLITY", name: "Polity", nameKey: "polity", isSystem: true },
      { userId, key: "HISTORY", name: "History", nameKey: "history", isSystem: true },
    ],
  });
  await tx.topic.createMany({
    data: seed.topics.map((topic) => ({
      userId,
      sourceNo: topic.sourceNo,
      subject: topic.subject,
      topic: topic.topic,
      coverage: topic.coverage,
      status: statusMap[topic.status] ?? "NOT_STARTED",
      confidence: topic.confidence ?? null,
    })),
  });
  await tx.dailyPlan.createMany({
    data: seed.dailyPlans.map((plan) => ({
      userId,
      day: plan.day,
      date: new Date(`${plan.date}T00:00:00.000Z`),
      weekday: plan.weekday,
      polityTopic: plan.polityTopic,
      polityCoverage: plan.polityCoverage,
      historyTopic: plan.historyTopic,
      historyCoverage: plan.historyCoverage,
      practiceTarget: plan.practiceTarget,
      status: statusMap[plan.status] ?? "NOT_STARTED",
      notes: plan.notes ?? null,
    })),
  });
}

export async function createUserWorkspace(email: string, passwordHash: string) {
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({ data: { email, passwordHash } });
    await createWorkspace(tx, user.id);
    return user;
  });
}
