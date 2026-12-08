import { handle } from 'hono/aws-lambda';
import { buildApp } from './app';
import { runReminders } from './lib/reminders';

const http = handle(buildApp());

export const handler = async (event: any, context?: any) => {
  // The hourly EventBridge schedule sends { source: 'aws.events' } instead of an HTTP request.
  if (event?.source === 'aws.events' || event?.['detail-type'] === 'Scheduled Event') {
    await runReminders();
    return { ok: true };
  }
  return (http as any)(event, context);
};
