import fs from "node:fs/promises";
import pg from "pg";

const sqlFile = process.argv[2];
const databaseUrl = process.env.DATABASE_URL;

if (!sqlFile) {
  throw new Error("Usage: node scripts/run-sql.mjs <sql-file>");
}

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required.");
}

const sql = await fs.readFile(sqlFile, "utf8");
const client = new pg.Client({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: false },
});

await client.connect();

try {
  await client.query(sql);
  console.log(`Ran ${sqlFile} successfully.`);
} finally {
  await client.end();
}
