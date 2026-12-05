// Cloud sync settings (SYNC-1 / AUTH-1). Brief: docs/phase-one/briefs/cloud-sync.md
//
// ONE source of truth: config/cloud.json at the repo root (also read by auth.cjs in the main process).
// The publishable (anon) key is PUBLIC BY DESIGN. It only identifies the project; Row Level Security on
// every table is what protects each person's data. NEVER put a service-role or secret key in this repo.
import cloud from '../../config/cloud.json';

export const SUPABASE_URL = cloud.SUPABASE_URL;
export const SUPABASE_PUBLISHABLE_KEY = cloud.SUPABASE_PUBLISHABLE_KEY;
