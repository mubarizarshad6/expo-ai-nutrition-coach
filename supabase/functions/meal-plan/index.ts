import { providerFromEnv } from '../_shared/providers.ts';
import { callerClient, supabaseQuota } from '../_shared/quota.ts';
import { createHandler } from './handler.ts';

const provider = providerFromEnv((k) => Deno.env.get(k));

Deno.serve((req) =>
  createHandler({
    provider,
    quota: supabaseQuota(callerClient(req)),
    now: () => new Date(),
    log: (message, data) => console.log(JSON.stringify({ fn: 'meal-plan', message, ...data })),
  })(req),
);
