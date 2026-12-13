import "dotenv/config";
import { hashPassword } from "./auth";
import { prisma } from "./db";
import { createUserWorkspace } from "./workspace";

async function createUser() {
  const email = process.env.UPSC_USER_EMAIL?.trim().toLowerCase();
  const password = process.env.UPSC_USER_PASSWORD;

  if (!email || !password) {
    throw new Error("Set UPSC_USER_EMAIL and UPSC_USER_PASSWORD before provisioning a user.");
  }
  if (password.length < 12) {
    throw new Error("Password must be at least 12 characters.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("UPSC_USER_EMAIL must be a valid email address.");
  }

  await createUserWorkspace(email, hashPassword(password));
  console.log(`Provisioned login for ${email}.`);
}

createUser()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Could not provision user.");
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
