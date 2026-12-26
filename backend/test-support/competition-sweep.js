// Test-only child process. Use the same isolated database as the parent suite.
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { processCompetitions } from "../src/modules/opportunities/competition.js";

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString) throw new Error("An isolated test database is required");
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
try {
  await processCompetitions(db, new Date(process.argv[2]));
} finally {
  await db.$disconnect();
}
