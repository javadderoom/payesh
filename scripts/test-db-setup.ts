// Creates and migrates the dedicated test database, then exits.
// Usage: npm run test:db:setup  (reads DATABASE_URL from .env.test or the environment)
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";

async function main() {
  try {
    process.loadEnvFile?.(".env.test");
  } catch {
    // DATABASE_URL may come from the environment (CI)
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is required. Copy .env.test.example to .env.test first."
    );
  }

  const target = new URL(connectionString);
  const databaseName = decodeURIComponent(target.pathname.replace(/^\//, ""));
  if (!databaseName.endsWith("_test")) {
    throw new Error(
      `Refusing to set up "${databaseName}": the test database name must end with "_test".`
    );
  }

  const adminUrl = new URL(connectionString);
  adminUrl.pathname = "/postgres";

  const admin = new Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  try {
    const existing = await admin.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [databaseName]
    );
    if (existing.rowCount === 0) {
      const quoted = `"${databaseName.replace(/"/g, '""')}"`;
      await admin.query(`CREATE DATABASE ${quoted}`);
      console.log(`Created test database: ${databaseName}`);
    }
  } finally {
    await admin.end();
  }

  const client = new Client({ connectionString });
  await client.connect();
  try {
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
    console.log(`Test database ready: ${databaseName}`);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
