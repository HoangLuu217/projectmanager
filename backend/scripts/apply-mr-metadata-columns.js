require('dotenv').config();
const { Client } = require('pg');

async function run() {
  const connectionString = String(process.env.DB_URL || process.env.DATABASE_URL || '').trim();

  if (!connectionString) {
    throw new Error('Missing DB_URL or DATABASE_URL in backend/.env');
  }

  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  await client.connect();

  try {
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_type
          WHERE typname = 'gitlab_merge_requests_pipeline_status_enum'
        ) THEN
          CREATE TYPE "gitlab_merge_requests_pipeline_status_enum" AS ENUM ('SUCCESS', 'FAILED', 'RUNNING');
        END IF;
      END
      $$;
    `);

    await client.query(`
      ALTER TABLE "gitlab_merge_requests"
      ADD COLUMN IF NOT EXISTS "author_name" character varying(255),
      ADD COLUMN IF NOT EXISTS "author_username" character varying(255),
      ADD COLUMN IF NOT EXISTS "author_avatar_url" character varying(1000),
      ADD COLUMN IF NOT EXISTS "comment_count" integer NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS "pipeline_status" "gitlab_merge_requests_pipeline_status_enum";
    `);

    const check = await client.query(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_name = 'gitlab_merge_requests'
        AND column_name IN (
          'author_name',
          'author_username',
          'author_avatar_url',
          'comment_count',
          'pipeline_status'
        )
      ORDER BY column_name;
    `);

    console.log('Columns now in DB:', check.rows.map((row) => row.column_name).join(', '));
  } finally {
    await client.end();
  }
}

run().catch((error) => {
  console.error('Apply columns failed:', error.message || error);
  process.exit(1);
});
