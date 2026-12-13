import "dotenv/config";
import express from "express";
import cors from "cors";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { Prisma, type Topic as TopicRecord } from "@prisma/client";
import { prisma } from "./db";
import { syncToGoogleSheets } from "./googleSheets";
import { authRouter, requireAuth } from "./auth";

const app = express();
const allowedOrigins = process.env.CORS_ORIGIN?.split(",").map((origin) => origin.trim()).filter(Boolean);
app.use(cors({ origin: allowedOrigins?.length ? allowedOrigins : true, credentials: true }));
app.use(express.json());

const status = z.enum(["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "NEEDS_REVISION"]);
const subjectName = z.string().trim().min(1).max(80).transform((name) => name.replace(/\s+/g, " "));
const plannerDate = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  })
  .refine((value) => value >= "1998-01-01" && value <= "3000-12-31");
const isoDate = z.string().datetime().nullable().optional();

async function syncToConfiguredSheets(event: Parameters<typeof syncToGoogleSheets>[0], userId: string) {
  const destinations = await prisma.googleSheet.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
  if (!destinations.length) {
    return { configured: false, synced: false, message: "No Google Sheets connected to this account" };
  }
  const results = await Promise.all(
    destinations.map((destination) => syncToGoogleSheets({ ...event, spreadsheetId: destination.spreadsheetId })),
  );
  const synced = results.filter((result) => result.synced).length;
  return {
    configured: results.some((result) => result.configured),
    synced: synced === results.length,
    message: synced === results.length
      ? `Updated ${synced} Google Sheet${synced === 1 ? "" : "s"}`
      : `Updated ${synced} of ${results.length} Google Sheets`,
    results: destinations.map((destination, index) => ({
      id: destination.id,
      name: destination.name,
      spreadsheetId: destination.spreadsheetId,
      ...results[index],
    })),
  };
}

async function syncTopic(item: TopicRecord, userId: string, action: "upsert" | "delete" = "upsert") {
  const subjectRecord = await prisma.subject.findFirst({
    where: { userId, key: item.subject },
    select: { name: true },
  });
  return syncToConfiguredSheets({
    action,
    sheet: item.subject === "POLITY"
      ? "Polity Tracker"
      : item.subject === "HISTORY"
        ? "History Tracker"
        : `${subjectRecord?.name ?? item.subject} Tracker`,
    key: `${item.subject}:${item.sourceNo}`,
    values: {
      Key: `${item.subject}:${item.sourceNo}`,
      No: item.sourceNo,
      Topic: item.topic,
      Coverage: item.coverage,
      Status: item.status,
      Confidence: item.confidence,
      Revision1: item.revision1?.toISOString() ?? "",
      Revision2: item.revision2?.toISOString() ?? "",
      Notes: item.notes ?? "",
    },
  }, userId);
}

app.get("/api/health", (_request, response) => response.json({ ok: true, service: "upsc-command-api" }));
app.get("/api/resources/textbooks", (_request, response) => response.redirect("https://ncert.nic.in/division/pd/online-textbook.php?ln=en"));
app.use("/api/auth", authRouter);
app.use("/api", requireAuth);

const playlistPreference = z.object({
  url: z.string().trim().max(1500).url().pipe(z.string().refine((value) => {
    const url = new URL(value);
    return url.protocol === "https:" && !!url.hostname && !url.username && !url.password;
  }, "Enter a valid HTTPS playlist link.").transform((value) => new URL(value).href).pipe(z.string().max(1500))),
});

app.get("/api/study-music/playlist", async (_request, response, next) => {
  try {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: response.locals.userId },
      select: { studyPlaylistUrl: true },
    });
    response.set("Cache-Control", "no-store").json({ url: user.studyPlaylistUrl });
  } catch (error) {
    next(error);
  }
});

app.put("/api/study-music/playlist", async (request, response, next) => {
  const input = playlistPreference.safeParse(request.body);
  if (!input.success) {
    response.status(400).json({ error: "Enter a valid HTTPS playlist link." });
    return;
  }
  try {
    const user = await prisma.user.update({
      where: { id: response.locals.userId },
      data: { studyPlaylistUrl: input.data.url },
      select: { studyPlaylistUrl: true },
    });
    response.set("Cache-Control", "no-store").json({ url: user.studyPlaylistUrl });
  } catch (error) {
    next(error);
  }
});

app.post("/api/study-music/spotify", async (request, response) => {
  const input = z.object({
    url: z.string().max(1500).regex(/^https:\/\/spotify\.link\/[a-z0-9]+\/?(?:\?[^#]*)?$/i),
  }).safeParse(request.body);
  if (!input.success) {
    response.status(400).json({ error: "Enter a Spotify short share link." });
    return;
  }

  try {
    const endpoint = new URL("https://open.spotify.com/oembed");
    endpoint.searchParams.set("url", input.data.url);
    const metadata = await fetch(endpoint, { redirect: "error", signal: AbortSignal.timeout(5000) });
    if (metadata.status === 404) {
      response.status(422).json({ error: "Spotify could not find a playlist for this link." });
      return;
    }
    if (!metadata.ok) throw new Error("Spotify oEmbed request failed");
    const data: unknown = await metadata.json();
    const parsed = z.object({ html: z.string() }).safeParse(data);
    const playlist = parsed.success && /\bsrc="https:\/\/open\.spotify\.com\/embed\/playlist\/([a-z0-9]{22})(?:[?"])/i.exec(parsed.data.html);
    if (!playlist) {
      response.status(422).json({ error: "This Spotify link did not resolve to a playlist." });
      return;
    }
    response.json({ url: `https://open.spotify.com/playlist/${playlist[1]}` });
  } catch {
    response.status(502).json({ error: "Could not reach Spotify. Try the full open.spotify.com playlist link." });
  }
});

app.get("/api/sync/status", async (_request, response, next) => {
  try {
    response.json({
      configured: Boolean(process.env.GOOGLE_SHEETS_WEBHOOK_URL && process.env.GOOGLE_SHEETS_WEBHOOK_SECRET),
      provider: "Google Apps Script Web App",
      sheetCount: await prisma.googleSheet.count({ where: { userId: response.locals.userId } }),
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/sheets", async (_request, response, next) => {
  try {
    const sheets = await prisma.googleSheet.findMany({
      where: { userId: response.locals.userId },
      orderBy: { createdAt: "asc" },
    });
    response.json(sheets);
  } catch (error) {
    next(error);
  }
});

app.post("/api/sheets", async (request, response, next) => {
  try {
    const body = z.object({ url: z.string().url().max(2048), name: z.string().trim().max(100).optional() }).parse(request.body);
    const url = new URL(body.url);
    const match = url.hostname === "docs.google.com" ? url.pathname.match(/^\/spreadsheets\/d\/([A-Za-z0-9_-]+)/) : null;
    if (url.protocol !== "https:" || !match) {
      response.status(400).json({ error: "Enter a Google Sheets URL in the format https://docs.google.com/spreadsheets/d/..." });
      return;
    }

    const sheet = await prisma.googleSheet.create({
      data: {
        userId: response.locals.userId,
        name: body.name?.trim() || "Google Sheet",
        spreadsheetId: match[1],
      },
    });
    response.status(201).json(sheet);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      response.status(409).json({ error: "This spreadsheet is already connected to your account" });
      return;
    }
    next(error);
  }
});

app.delete("/api/sheets/:id", async (request, response, next) => {
  try {
    const result = await prisma.googleSheet.deleteMany({
      where: { id: request.params.id, userId: response.locals.userId },
    });
    if (!result.count) {
      response.status(404).json({ error: "Spreadsheet connection not found" });
      return;
    }
    response.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

app.get("/api/dashboard", async (_request, response, next) => {
  try {
    const userId = response.locals.userId as string;
    const [total, completed, needsRevision, polityTotal, historyTotal, plans, plansDone, taskCount] = await Promise.all([
      prisma.topic.count({ where: { userId } }),
      prisma.topic.count({ where: { userId, status: "COMPLETED" } }),
      prisma.topic.count({ where: { userId, status: "NEEDS_REVISION" } }),
      prisma.topic.count({ where: { userId, subject: "POLITY" } }),
      prisma.topic.count({ where: { userId, subject: "HISTORY" } }),
      prisma.dailyPlan.count({ where: { userId } }),
      prisma.dailyPlan.count({ where: { userId, status: "COMPLETED" } }),
      prisma.task.count({ where: { userId, deleted: false } }),
    ]);
    response.json({
      total,
      completed,
      needsRevision,
      completion: total ? Math.round((completed / total) * 100) : 0,
      polityTotal,
      historyTotal,
      plans,
      plansDone,
      taskCount,
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/dashboard/study-days", async (_request, response, next) => {
  try {
    const userId = response.locals.userId as string;
    const days = await prisma.$queryRaw<{ date: string; seconds: number }[]>`
      SELECT to_char(("completedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date, 'YYYY-MM-DD') AS date,
             SUM("durationSeconds")::double precision AS seconds
      FROM "StudySession"
      WHERE "userId" = ${userId} AND NOT "isBreak"
      GROUP BY 1
      ORDER BY 1 DESC
    `;
    response.json(days);
  } catch (error) {
    next(error);
  }
});

app.get("/api/subjects", async (_request, response, next) => {
  try {
    const userId = response.locals.userId as string;
    const [subjects, counts] = await Promise.all([
      prisma.subject.findMany({
        where: { userId },
        select: { id: true, key: true, name: true, isSystem: true },
        orderBy: { name: "asc" },
      }),
      prisma.topic.groupBy({ by: ["subject", "status"], where: { userId }, _count: { _all: true } }),
    ]);
    const progressBySubject = new Map<string, { total: number; completed: number }>();
    for (const count of counts) {
      const progress = progressBySubject.get(count.subject) ?? { total: 0, completed: 0 };
      progress.total += count._count._all;
      if (count.status === "COMPLETED") progress.completed += count._count._all;
      progressBySubject.set(count.subject, progress);
    }
    response.json(subjects.map((subject) => ({
      ...subject,
      progress: progressBySubject.get(subject.key) ?? { total: 0, completed: 0 },
    })));
  } catch (error) {
    next(error);
  }
});

app.post("/api/subjects", async (request, response, next) => {
  try {
    const body = z.object({ name: subjectName }).parse(request.body);
    const subject = await prisma.subject.create({
      data: {
        userId: response.locals.userId,
        key: `CUSTOM_${randomUUID().replace(/-/g, "").toUpperCase()}`,
        name: body.name,
        nameKey: body.name.toLocaleLowerCase("en-US"),
      },
      select: { id: true, key: true, name: true, isSystem: true },
    });
    response.status(201).json(subject);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      response.status(409).json({ error: "That subject already exists in your workspace" });
      return;
    }
    next(error);
  }
});

app.patch("/api/subjects/:key", async (request, response, next) => {
  try {
    const body = z.object({ name: subjectName }).parse(request.body);
    const userId = response.locals.userId as string;
    const existing = await prisma.subject.findFirst({
      where: { userId, key: request.params.key },
    });
    if (!existing) {
      response.status(404).json({ error: "Subject not found" });
      return;
    }
    const subject = await prisma.subject.update({
      where: { id: existing.id },
      data: { name: body.name, nameKey: body.name.toLocaleLowerCase("en-US") },
      select: { id: true, key: true, name: true, isSystem: true },
    });
    response.json(subject);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      response.status(409).json({ error: "That subject already exists in your workspace" });
      return;
    }
    next(error);
  }
});

app.get("/api/topics", async (request, response, next) => {
  try {
    const requestedSubject = request.query.subject;
    if (requestedSubject !== undefined) {
      const parsedSubject = z.string().min(1).safeParse(requestedSubject);
      if (!parsedSubject.success) {
        response.status(400).json({ error: "subject must be a valid subject key" });
        return;
      }
      const exists = await prisma.subject.findFirst({
        where: { userId: response.locals.userId, key: parsedSubject.data },
        select: { id: true },
      });
      if (!exists) {
        response.status(404).json({ error: "Subject not found" });
        return;
      }
    }
    response.json(await prisma.topic.findMany({
      where: {
        userId: response.locals.userId,
        ...(requestedSubject ? { subject: requestedSubject as string } : {}),
      },
      orderBy: [{ subject: "asc" }, { sourceNo: "asc" }],
    }));
  } catch (error) {
    next(error);
  }
});

app.post("/api/topics", async (request, response, next) => {
  try {
    const body = z.object({
      subject: z.string().trim().min(1).max(100),
      topic: z.string().trim().min(1).max(200),
      coverage: z.string().trim().max(10000).optional(),
    }).parse(request.body);
    const userId = response.locals.userId as string;
    const subjectRecord = await prisma.subject.findFirst({
      where: { userId, key: body.subject },
      select: { key: true },
    });
    if (!subjectRecord) {
      response.status(400).json({ error: "Select a subject from your workspace" });
      return;
    }

    const existing = await prisma.topic.aggregate({
      where: { userId, subject: body.subject },
      _max: { sourceNo: true },
    });
    const item = await prisma.topic.create({
      data: {
        userId,
        subject: body.subject,
        sourceNo: (existing._max.sourceNo ?? 0) + 1,
        topic: body.topic,
        coverage: body.coverage ?? "",
      },
    });
    const sync = await syncTopic(item, userId);
    response.status(201).json({ item, sync });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      response.status(409).json({ error: "Topic numbering changed. Refresh and try again." });
      return;
    }
    next(error);
  }
});

app.patch("/api/topics/:id", async (request, response, next) => {
  try {
    const body = z.object({
      topic: z.string().trim().min(1).max(200).optional(),
      coverage: z.string().trim().max(10000).optional(),
      status: status.optional(),
      confidence: z.number().int().min(1).max(5).nullable().optional(),
      notes: z.string().max(10000).nullable().optional(),
      revision1: isoDate,
      revision2: isoDate,
    }).parse(request.body);
    const userId = response.locals.userId as string;
    const existing = await prisma.topic.findFirst({ where: { id: request.params.id, userId } });
    if (!existing) {
      response.status(404).json({ error: "Topic not found" });
      return;
    }
    const item = await prisma.topic.update({
      where: { id: existing.id },
      data: {
        ...body,
        revision1: body.revision1 === undefined ? undefined : body.revision1 ? new Date(body.revision1) : null,
        revision2: body.revision2 === undefined ? undefined : body.revision2 ? new Date(body.revision2) : null,
      },
    });
    const sync = await syncTopic(item, userId);
    response.json({ item, sync });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/topics/:id", async (request, response, next) => {
  try {
    const userId = response.locals.userId as string;
    const existing = await prisma.topic.findFirst({ where: { id: request.params.id, userId } });
    if (!existing) {
      response.status(404).json({ error: "Topic not found" });
      return;
    }
    const deleted = await prisma.topic.deleteMany({
      where: { id: existing.id, userId },
    });
    if (!deleted.count) {
      response.status(404).json({ error: "Topic not found" });
      return;
    }
    const sync = await syncTopic(existing, userId, "delete");
    response.json({ ok: true, sync });
  } catch (error) {
    next(error);
  }
});

app.get("/api/plans", async (request, response, next) => {
  try {
    const query = z.object({
      from: plannerDate.optional(),
      to: plannerDate.optional(),
    }).safeParse(request.query);
    if (!query.success) {
      response.status(400).json({ error: "Use valid dates from 1998-01-01 through 3000-12-31" });
      return;
    }
    const fromText = query.data.from ?? "2026-12-07";
    const toText = query.data.to ?? "2027-01-31";
    if (fromText > toText) {
      response.status(400).json({ error: "Start date must be on or before end date" });
      return;
    }
    const from = new Date(`${fromText}T00:00:00.000Z`);
    const to = new Date(`${toText}T23:59:59.999Z`);
    response.json(await prisma.dailyPlan.findMany({
      where: { userId: response.locals.userId, date: { gte: from, lte: to } },
      orderBy: { day: "asc" },
    }));
  } catch (error) {
    next(error);
  }
});

app.patch("/api/plans/:id", async (request, response, next) => {
  try {
    const body = z.object({ status: status.optional(), notes: z.string().max(10000).nullable().optional() }).parse(request.body);
    const userId = response.locals.userId as string;
    const existing = await prisma.dailyPlan.findFirst({ where: { id: request.params.id, userId } });
    if (!existing) {
      response.status(404).json({ error: "Daily plan not found" });
      return;
    }
    const item = await prisma.dailyPlan.update({ where: { id: existing.id }, data: body });
    const sync = await syncToConfiguredSheets({
      action: "upsert",
      sheet: "Daily Planner",
      key: String(item.day),
      values: {
        Key: String(item.day),
        Day: item.day,
        Date: item.date.toISOString().slice(0, 10),
        Weekday: item.weekday,
        PolityTopic: item.polityTopic,
        PolityCoverage: item.polityCoverage,
        HistoryTopic: item.historyTopic,
        HistoryCoverage: item.historyCoverage,
        PracticeTarget: item.practiceTarget,
        Status: item.status,
        Notes: item.notes ?? "",
      },
    }, userId);
    response.json({ item, sync });
  } catch (error) {
    next(error);
  }
});

app.get("/api/notes", async (_request, response, next) => {
  try {
    const notes = await prisma.note.findMany({
      where: { userId: response.locals.userId },
      orderBy: { updatedAt: "desc" },
      take: 100,
      include: { _count: { select: { revisions: true } } },
    });
    response.json(notes);
  } catch (error) {
    next(error);
  }
});

app.post("/api/notes", async (request, response, next) => {
  try {
    const body = z.object({
      title: z.string().trim().min(1).max(200),
      content: z.string().max(20000),
      subject: z.string().trim().min(1).max(100).nullable().optional(),
    }).parse(request.body);
    const userId = response.locals.userId as string;
    if (body.subject && !await prisma.subject.findFirst({ where: { userId, key: body.subject } })) {
      response.status(400).json({ error: "Select a subject from your workspace" });
      return;
    }
    const note = await prisma.note.create({
      data: {
        userId,
        title: body.title,
        content: body.content,
        subject: body.subject ?? null,
        revisions: {
          create: {
            title: body.title,
            content: body.content,
            subject: body.subject ?? null,
          },
        },
      },
      include: { _count: { select: { revisions: true } } },
    });
    response.status(201).json(note);
  } catch (error) {
    next(error);
  }
});

app.patch("/api/notes/:id", async (request, response, next) => {
  try {
    const body = z.object({
      title: z.string().trim().min(1).max(200).optional(),
      content: z.string().max(20000).optional(),
      subject: z.string().trim().min(1).max(100).nullable().optional(),
    }).refine((value) => Object.keys(value).length > 0).parse(request.body);
    const userId = response.locals.userId as string;
    if (body.subject && !await prisma.subject.findFirst({ where: { userId, key: body.subject } })) {
      response.status(400).json({ error: "Select a subject from your workspace" });
      return;
    }
    const existing = await prisma.note.findFirst({ where: { id: request.params.id, userId } });
    if (!existing) {
      response.status(404).json({ error: "Note not found" });
      return;
    }
    const changed = (body.title !== undefined && body.title !== existing.title)
      || (body.content !== undefined && body.content !== existing.content)
      || (body.subject !== undefined && body.subject !== existing.subject);
    const note = await prisma.$transaction(async (transaction) => {
      const updated = await transaction.note.update({
        where: { id: existing.id },
        data: body,
      });
      if (changed) {
        await transaction.noteRevision.create({
          data: {
            noteId: updated.id,
            title: updated.title,
            content: updated.content,
            subject: updated.subject,
          },
        });
      }
      return transaction.note.findUniqueOrThrow({
        where: { id: updated.id },
        include: { _count: { select: { revisions: true } } },
      });
    });
    response.json(note);
  } catch (error) {
    next(error);
  }
});

app.get("/api/notes/:id/history", async (request, response, next) => {
  try {
    const note = await prisma.note.findFirst({
      where: { id: request.params.id, userId: response.locals.userId },
      select: { id: true },
    });
    if (!note) {
      response.status(404).json({ error: "Note not found" });
      return;
    }
    const history = await prisma.noteRevision.findMany({
      where: { noteId: note.id },
      orderBy: { savedAt: "desc" },
      take: 50,
    });
    response.json(history);
  } catch (error) {
    next(error);
  }
});

app.delete("/api/notes/:id", async (request, response, next) => {
  try {
    const result = await prisma.note.deleteMany({
      where: { id: request.params.id, userId: response.locals.userId },
    });
    if (!result.count) {
      response.status(404).json({ error: "Note not found" });
      return;
    }
    response.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

app.get("/api/study-sessions", async (_request, response, next) => {
  try {
    const sessions = await prisma.studySession.findMany({
      where: { userId: response.locals.userId, isBreak: false },
      orderBy: { completedAt: "desc" },
      take: 50,
    });
    response.json(sessions);
  } catch (error) {
    next(error);
  }
});

app.get("/api/study-sessions/summary", async (request, response, next) => {
  try {
    const range = z.object({ from: plannerDate.optional(), to: plannerDate.optional() })
      .refine(({ from, to }) => (!from && !to) || Boolean(from && to && from <= to))
      .safeParse(request.query);
    if (!range.success) {
      response.status(400).json({ error: "Choose a valid start and end date in order." });
      return;
    }
    const { from, to } = range.data;
    let completedAt: Prisma.DateTimeFilter | undefined;
    if (from && to) {
      const startOfRange = new Date(`${from}T00:00:00+05:30`);
      const endOfRange = new Date(`${to}T00:00:00+05:30`);
      endOfRange.setUTCDate(endOfRange.getUTCDate() + 1);
      completedAt = { gte: startOfRange, lt: endOfRange };
    }
    const userId = response.locals.userId as string;
    const [sessions, [today]] = await prisma.$transaction([
      prisma.studySession.findMany({
        where: { userId, isBreak: false, completedAt },
        orderBy: { completedAt: "desc" },
        take: 10,
      }),
      prisma.$queryRaw<{ sessions: number; focusSeconds: number; breaks: number }[]>`
        SELECT COUNT(*) FILTER (WHERE NOT "isBreak")::int AS sessions,
               COALESCE(SUM("durationSeconds") FILTER (WHERE NOT "isBreak"), 0)::int AS "focusSeconds",
               COUNT(*) FILTER (WHERE "isBreak")::int AS breaks
        FROM "StudySession"
        WHERE "userId" = ${userId}
          AND ("completedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date =
              (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date
      `,
    ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    response.json({ sessions, today, goalSeconds: 5 * 60 * 60 });
  } catch (error) {
    next(error);
  }
});

app.post("/api/study-sessions", async (request, response, next) => {
  try {
    const body = z.object({
      durationSeconds: z.number().int().min(1).max(36000),
      subject: z.string().trim().min(1).max(100).nullable().optional(),
      topicId: z.string().min(1).max(100).nullable().optional(),
      isBreak: z.boolean().optional(),
    }).parse(request.body);
    const userId = response.locals.userId as string;
    const topic = body.topicId && !body.isBreak
      ? await prisma.topic.findFirst({ where: { id: body.topicId, userId }, select: { subject: true, topic: true } })
      : null;
    if (body.topicId && !topic) {
      response.status(400).json({ error: "Select a topic from your workspace" });
      return;
    }
    if (body.subject && !await prisma.subject.findFirst({ where: { userId, key: body.subject } })) {
      response.status(400).json({ error: "Select a subject from your workspace" });
      return;
    }
    const session = await prisma.studySession.create({
      data: {
        userId,
        durationSeconds: body.durationSeconds,
        subject: body.isBreak ? null : topic?.subject ?? body.subject ?? null,
        topic: topic?.topic ?? null,
        isBreak: body.isBreak ?? false,
      },
    });
    response.status(201).json(session);
  } catch (error) {
    next(error);
  }
});

app.delete("/api/study-sessions/:id", async (request, response, next) => {
  try {
    const result = await prisma.studySession.deleteMany({
      where: { id: request.params.id, userId: response.locals.userId },
    });
    if (!result.count) {
      response.status(404).json({ error: "Study session not found" });
      return;
    }
    response.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

app.get("/api/tasks", async (_request, response, next) => {
  try {
    response.json(await prisma.task.findMany({
      where: { userId: response.locals.userId, deleted: false },
      orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
    }));
  } catch (error) {
    next(error);
  }
});

app.post("/api/tasks", async (request, response, next) => {
  try {
    const body = z.object({
      title: z.string().trim().min(1).max(200),
      subject: z.string().trim().min(1).max(100).nullable().optional(),
      dueDate: isoDate,
      notes: z.string().max(10000).nullable().optional(),
    }).parse(request.body);
    const userId = response.locals.userId as string;
    if (body.subject && !await prisma.subject.findFirst({ where: { userId, key: body.subject } })) {
      response.status(400).json({ error: "Select a subject from your workspace" });
      return;
    }
    const item = await prisma.task.create({
      data: {
        userId,
        title: body.title,
        subject: body.subject ?? null,
        dueDate: body.dueDate ? new Date(body.dueDate) : null,
        notes: body.notes ?? null,
      },
    });
    const sync = await syncToConfiguredSheets({
      action: "upsert",
      sheet: "App Tasks",
      key: item.id,
      values: {
        Key: item.id,
        Task: item.title,
        Subject: item.subject ?? "",
        DueDate: item.dueDate?.toISOString().slice(0, 10) ?? "",
        Status: item.status,
        Notes: item.notes ?? "",
        CreatedAt: item.createdAt.toISOString(),
        UpdatedAt: item.updatedAt.toISOString(),
      },
    }, userId);
    response.status(201).json({ item, sync });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/tasks/:id", async (request, response, next) => {
  try {
    const body = z.object({
      title: z.string().trim().min(1).max(200).optional(),
      subject: z.string().trim().min(1).max(100).nullable().optional(),
      dueDate: isoDate,
      status: status.optional(),
      notes: z.string().max(10000).nullable().optional(),
    }).parse(request.body);
    const userId = response.locals.userId as string;
    if (body.subject && !await prisma.subject.findFirst({ where: { userId, key: body.subject } })) {
      response.status(400).json({ error: "Select a subject from your workspace" });
      return;
    }
    const existing = await prisma.task.findFirst({ where: { id: request.params.id, userId } });
    if (!existing) {
      response.status(404).json({ error: "Task not found" });
      return;
    }
    const item = await prisma.task.update({
      where: { id: existing.id },
      data: {
        ...body,
        dueDate: body.dueDate === undefined ? undefined : body.dueDate ? new Date(body.dueDate) : null,
      },
    });
    const sync = await syncToConfiguredSheets({
      action: "upsert",
      sheet: "App Tasks",
      key: item.id,
      values: {
        Key: item.id,
        Task: item.title,
        Subject: item.subject ?? "",
        DueDate: item.dueDate?.toISOString().slice(0, 10) ?? "",
        Status: item.status,
        Notes: item.notes ?? "",
        CreatedAt: item.createdAt.toISOString(),
        UpdatedAt: item.updatedAt.toISOString(),
      },
    }, userId);
    response.json({ item, sync });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/tasks/:id", async (request, response, next) => {
  try {
    const userId = response.locals.userId as string;
    const existing = await prisma.task.findFirst({ where: { id: request.params.id, userId } });
    if (!existing) {
      response.status(404).json({ error: "Task not found" });
      return;
    }
    await prisma.task.update({ where: { id: existing.id }, data: { deleted: true } });
    const sync = await syncToConfiguredSheets({
      action: "upsert",
      sheet: "App Tasks",
      key: existing.id,
      values: {
        Key: existing.id,
        Task: existing.title,
        Subject: existing.subject ?? "",
        DueDate: existing.dueDate?.toISOString().slice(0, 10) ?? "",
        Status: "DELETED",
        Notes: existing.notes ?? "",
        CreatedAt: existing.createdAt.toISOString(),
        UpdatedAt: existing.updatedAt.toISOString(),
      },
    }, userId);
    response.json({ ok: true, sync });
  } catch (error) {
    next(error);
  }
});

app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
  console.error(error);
  if (error instanceof z.ZodError) {
    response.status(400).json({ error: "Invalid request", details: error.flatten() });
    return;
  }
  response.status(500).json({ error: "Internal server error" });
});

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => console.log(`UPSC Command API listening on http://localhost:${port}`));
