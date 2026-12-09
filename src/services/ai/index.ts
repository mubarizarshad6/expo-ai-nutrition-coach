import { config } from '@/lib/config';

import { demoAi } from './demo';
import { supabaseAi } from './supabase';
import type { AiClient } from './types';

export const ai: AiClient = config.mode === 'supabase' ? supabaseAi : demoAi;
export * from './types';
