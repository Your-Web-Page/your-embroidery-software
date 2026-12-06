import { postgresAdapter } from '@payloadcms/db-postgres'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'node:path'
import { buildConfig, type Config } from 'payload'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

import { Projects } from './collections/Projects'
import { Users } from './collections/Users'
// The two dialects need their own SQL. A production server applies the right
// set on first start, so a fresh database gets its tables with no manual step.
import { migrations as postgresMigrations } from './migrations/postgres'
import { migrations as sqliteMigrations } from './migrations/sqlite'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

// SERVER_URL is read at runtime (the image sets it); NEXT_PUBLIC_SERVER_URL is
// the build-time fallback used by development and the standalone build. The
// default is the local address docker compose serves, so a fresh container
// works over plain HTTP; behind Dokploy set SERVER_URL to the public https
// address. The editor server forwards X-Forwarded-Proto/Host to Payload, so
// cookies and absolute links use whichever origin people actually visited.
const serverURL = (
  process.env.SERVER_URL ||
  process.env.NEXT_PUBLIC_SERVER_URL ||
  'http://localhost:8080'
).replace(/\/+$/, '')
const payloadSecret = process.env.PAYLOAD_SECRET || ''
// Never let a known example or a short value sign production tokens. The
// The image build passes a long CI-only placeholder; runtime gets the real one.
// (The placeholder is deliberately not one of the rejected names below.)
if (
  payloadSecret.length < 32 ||
  /change-me|development-only|build-only|build-time|replace-with|32-chars|example/i.test(
    payloadSecret,
  )
)
  throw new Error(
    'PAYLOAD_SECRET must be a long random value of at least 32 characters (see cms/.env.example).',
  )
const databaseURL = process.env.DATABASE_URL || process.env.DATABASE_URI || 'file:./cms.db'
const postgres = /^postgres(ql)?:\/\//i.test(databaseURL)
// Self-hosted installs get their tables on first start. Set this to false and
// run Payload migrations yourself when you prefer reviewable schema changes.
const push = process.env.PAYLOAD_DB_PUSH !== 'false'

const configuredOrigins = (process.env.CLOUD_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)
const origins = [
  ...new Set([
    serverURL,
    'http://localhost:1420',
    'http://127.0.0.1:1420',
    'http://localhost:3000',
    'http://localhost:8080',
    'http://127.0.0.1:8080',
    // the desktop shells (Tauri) load from these origins
    'tauri://localhost',
    'http://tauri.localhost',
    'https://tauri.localhost',
    ...configuredOrigins,
  ]),
]

// Saved designs are files in the projects collection's upload folder
// (MEDIA_DIR, /data/media in the image), with the title, owner and details in
// the database. Payload's own file route checks the signed-in account before it
// serves one. There is no object storage: keep MEDIA_DIR on the data volume.

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: { baseDir: path.resolve(dirname) },
    meta: {
      titleSuffix: ' — Yes Cloud',
      description: 'Accounts and saved designs for Yes',
    },
  },
  collections: [Users, Projects],
  editor: lexicalEditor(),
  // A .yes project can carry reference pictures; allow the same 256 MB the
  // editor's own file limit uses, not Payload's smaller 20/50 MB defaults.
  bodyParser: {
    limits: { fileSize: 256 * 1024 * 1024 },
    requestSizeLimit: 256 * 1024 * 1024,
  } as Config['bodyParser'],
  secret: payloadSecret,
  serverURL,
  routes: {
    admin: '/admin',
    api: '/payload',
    graphQL: '/payload/graphql',
    graphQLPlayground: '/payload/graphql-playground',
  },
  graphQL: { disable: true },
  cors: { origins, headers: ['Authorization', 'Content-Type'] },
  csrf: origins,
  db: postgres
    ? postgresAdapter({
        pool: { connectionString: databaseURL },
        push,
        prodMigrations: postgresMigrations,
        migrationDir: path.resolve(dirname, 'migrations/postgres'),
      })
    : sqliteAdapter({
        client: { url: databaseURL },
        push,
        wal: true,
        prodMigrations: sqliteMigrations,
        migrationDir: path.resolve(dirname, 'migrations/sqlite'),
      }),
  sharp,
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  telemetry: false,
})
