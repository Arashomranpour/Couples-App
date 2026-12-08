// Local development server. Uses the real AWS table/bucket named in the environment.
//   TABLE_NAME=our-space-dev BUCKET_NAME=<bucket> AWS_REGION=eu-west-1 npm run dev:api
import { serve } from '@hono/node-server';
import { buildApp } from './app';

process.env.LOCAL = '1';
const app = buildApp();
const port = Number(process.env.PORT) || 8787;
serve({ fetch: app.fetch, port });
console.log(`API on http://localhost:${port}`);
