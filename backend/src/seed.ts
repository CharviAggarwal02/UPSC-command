import "dotenv/config";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaClient, StudyStatus } from "@prisma/client";
const prisma = new PrismaClient();
const data = JSON.parse(readFileSync(join(process.cwd(), "../data/tracker-seed.json"), "utf8"));
const statusMap: Record<string, StudyStatus> = {"Not Started":"NOT_STARTED","In Progress":"IN_PROGRESS","Completed":"COMPLETED","Needs Revision":"NEEDS_REVISION","NOT_STARTED":"NOT_STARTED"};
async function main() {
  for (const t of data.topics) {
    const subject = String(t.subject);
    const existing = await prisma.topic.findFirst({where:{userId:null,subject,sourceNo:t.sourceNo}});
    if (existing) {
      await prisma.topic.update({where:{id:existing.id},data:{topic:t.topic,coverage:t.coverage}});
    } else {
      await prisma.topic.create({data:{userId:null,subject,sourceNo:t.sourceNo,topic:t.topic,coverage:t.coverage,status:statusMap[t.status] ?? "NOT_STARTED",confidence:t.confidence ?? null}});
    }
  }
  for (const p of data.dailyPlans) {
    const date = new Date(`${p.date}T00:00:00.000Z`);
    const existing = await prisma.dailyPlan.findFirst({where:{userId:null,day:p.day}});
    if (existing) {
      await prisma.dailyPlan.update({where:{id:existing.id},data:{date,weekday:p.weekday,polityTopic:p.polityTopic,polityCoverage:p.polityCoverage,historyTopic:p.historyTopic,historyCoverage:p.historyCoverage,practiceTarget:p.practiceTarget}});
    } else {
      await prisma.dailyPlan.create({data:{userId:null,day:p.day,date,weekday:p.weekday,polityTopic:p.polityTopic,polityCoverage:p.polityCoverage,historyTopic:p.historyTopic,historyCoverage:p.historyCoverage,practiceTarget:p.practiceTarget,status:statusMap[p.status] ?? "NOT_STARTED",notes:p.notes ?? null}});
    }
  }
  console.log(`Imported ${data.topics.length} topics and ${data.dailyPlans.length} daily plans.`);
}
main().catch(e=>{console.error(e);process.exit(1)}).finally(()=>prisma.$disconnect());
