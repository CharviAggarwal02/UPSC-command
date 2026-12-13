import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import express, { type NextFunction, type Request, type Response } from "express";
import { Prisma } from "@prisma/client";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { prisma } from "./db";
import { createWorkspace } from "./workspace";

const SESSION_COOKIE = "upsc_command_session";
const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
const router = express.Router();

declare global {
  namespace Express {
    interface Request {
      auth?: { userId: string; email: string; firstName: string | null; examPreparation: string | null; tokenHash: string };
    }
  }
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, hash] = storedHash.split(":");
  if (!salt || !hash || !/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{128}$/.test(hash)) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, salt, expected.length);
  return timingSafeEqual(actual, expected);
}

function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function readCookie(request: Request, name: string): string | undefined {
  const cookie = request.headers.cookie?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  if (!cookie) return undefined;
  try {
    return decodeURIComponent(cookie.slice(name.length + 1));
  } catch {
    return undefined;
  }
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/api",
    maxAge: SESSION_DURATION_MS,
  };
}

function withExamName<T extends { examPreparation: string | null }>(account: T) {
  const examName = account.examPreparation?.trim().replace(/\s+/g, " ").toUpperCase() || "UPSC";
  return { ...account, examName };
}

async function createSession(user: { id: string; email: string; firstName: string | null; examPreparation: string | null }, client: "web" | "mobile" | undefined, response: Response) {
  const token = randomBytes(32).toString("hex");
  const tokenHash = hashSessionToken(token);
  await prisma.session.create({
    data: { tokenHash, userId: user.id, expiresAt: new Date(Date.now() + SESSION_DURATION_MS) },
  });

  if (client === "mobile") {
    response.json({ user: withExamName(user), token });
    return;
  }
  response.cookie(SESSION_COOKIE, token, cookieOptions());
  response.json({ user: withExamName(user) });
}

export async function requireAuth(request: Request, response: Response, next: NextFunction) {
  const authorization = request.get("authorization");
  const bearer = authorization?.match(/^Bearer ([a-f0-9]{64})$/i)?.[1];
  const token = bearer ?? readCookie(request, SESSION_COOKIE);
  if (!token || !/^[a-f0-9]{64}$/i.test(token)) {
    return response.status(401).json({ error: "Authentication required" });
  }

  try {
    const tokenHash = hashSessionToken(token);
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: { user: { select: { id: true, email: true, firstName: true, examPreparation: true } } },
    });
    if (!session) return response.status(401).json({ error: "Authentication required" });
    if (session.expiresAt <= new Date()) {
      await prisma.session.delete({ where: { tokenHash } });
      return response.status(401).json({ error: "Session expired" });
    }
    request.auth = { userId: session.user.id, email: session.user.email, firstName: session.user.firstName, examPreparation: session.user.examPreparation, tokenHash };
    response.locals.userId = session.user.id;
    next();
  } catch (error) {
    next(error);
  }
}

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skip: () => process.env.NODE_ENV !== "production",
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many login attempts. Please try again later." },
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many sign-up attempts. Please try again later." },
});

const profileContactNumber = z.string().trim().max(30).refine((value) => {
  const normalized = value.replace(/[\s().-]/g, "");
  return /^\+?\d{7,15}$/.test(normalized);
}, "Enter a valid contact number.");
const profileEmail = z.string().trim().email("Enter a valid email address.").max(254).toLowerCase();
const profileSelect = {
  firstName: true, lastName: true, email: true, contactNumber: true, examPreparation: true,
} as const;

router.post("/register", registerLimiter, async (request, response, next) => {
  try {
    const body = z.object({
      email: z.string().email().max(254),
      password: z.string().min(12).max(1024),
      client: z.enum(["web", "mobile"]).optional(),
      profile: z.object({
        firstName: z.string().trim().min(1, "Enter your first name.").max(80),
        lastName: z.string().trim().min(1, "Enter your last name.").max(80),
        contactNumber: profileContactNumber,
        examPreparation: z.string().trim().min(1, "Describe which exam you are preparing for.").max(500),
      }).optional(),
    }).parse(request.body);

    const email = body.email.trim().toLowerCase();
    const user = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: { email, passwordHash: hashPassword(body.password), ...body.profile },
        select: { id: true, email: true, firstName: true, examPreparation: true },
      });
      await createWorkspace(tx, createdUser.id);
      return createdUser;
    });
    await createSession(user, body.client, response);
  } catch (error) {
    if (error instanceof z.ZodError) {
      response.status(400).json({ error: error.issues[0].message });
      return;
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      response.status(409).json({ error: "Unable to create an account with this email." });
      return;
    }
    next(error);
  }
});

router.post("/login", loginLimiter, async (request, response, next) => {
  try {
    const body = z.object({
      email: z.string().email().max(254),
      password: z.string().min(1).max(1024),
      client: z.enum(["web", "mobile"]).optional(),
    }).parse(request.body);

    const email = body.email.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !verifyPassword(body.password, user.passwordHash)) {
      return response.status(401).json({ error: "Invalid email or password" });
    }

    await createSession({ id: user.id, email: user.email, firstName: user.firstName, examPreparation: user.examPreparation }, body.client, response);
  } catch (error) {
    next(error);
  }
});

router.get("/me", requireAuth, (request, response) => {
  const { userId: id, email, firstName, examPreparation } = request.auth!;
  response.json({ user: withExamName({ id, email, firstName, examPreparation }) });
});

router.get("/profile", requireAuth, async (request, response, next) => {
  try {
    const profile = await prisma.user.findUnique({
      where: { id: request.auth!.userId },
      select: profileSelect,
    });
    if (!profile) {
      response.status(404).json({ error: "Profile not found." });
      return;
    }
    response.set("Cache-Control", "no-store").json(withExamName(profile));
  } catch (error) {
    next(error);
  }
});

router.patch("/profile", requireAuth, async (request, response, next) => {
  try {
    const body = z.object({
      firstName: z.string().trim().max(80),
      lastName: z.string().trim().max(80),
      email: profileEmail,
      contactNumber: z.union([z.literal(""), profileContactNumber]),
      examPreparation: z.string().trim().max(500),
      currentPassword: z.string().max(1024).optional(),
    }).parse(request.body);
    const userId = request.auth!.userId;
    const currentEmail = request.auth!.email;
    if (body.email !== currentEmail) {
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
      if (!body.currentPassword || !user || !verifyPassword(body.currentPassword, user.passwordHash)) {
        response.status(403).json({ error: "Enter your current password to change your email address." });
        return;
      }
    }
    // Match the email read by requireAuth so a concurrent email change cannot be silently overwritten.
    const profile = await prisma.user.update({
      where: { id: userId, email: currentEmail },
      data: {
        firstName: body.firstName || null,
        lastName: body.lastName || null,
        email: body.email,
        contactNumber: body.contactNumber || null,
        examPreparation: body.examPreparation || null,
      },
      select: profileSelect,
    });
    response.set("Cache-Control", "no-store").json(withExamName(profile));
  } catch (error) {
    if (error instanceof z.ZodError) {
      response.status(400).json({ error: error.issues[0].message });
      return;
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      response.status(409).json({ error: "That email address is already in use." });
      return;
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      response.status(409).json({ error: "Your profile changed during this update. Reopen it and try again." });
      return;
    }
    next(error);
  }
});

router.post("/logout", requireAuth, async (request, response, next) => {
  try {
    await prisma.session.delete({ where: { tokenHash: request.auth!.tokenHash } });
    response.clearCookie(SESSION_COOKIE, cookieOptions());
    response.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

export const authRouter = router;
