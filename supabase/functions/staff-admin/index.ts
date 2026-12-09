// Supabase Edge Function: staff-admin
// Handles privileged staff provisioning & password reset using the service role key.
// Strictly authenticates caller JWT and verifies active 'owner' role before any mutation.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-api-version',
  'Content-Type': 'application/json',
};

interface CreateStaffPayload {
  action: 'create_staff';
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  role: 'manager' | 'staff';
  hourlyRate?: number;
}

interface ResetPasswordPayload {
  action: 'reset_password';
  staffId: string;
  newPassword: string;
}

type AdminPayload = CreateStaffPayload | ResetPasswordPayload;

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: CORS_HEADERS });
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse({ error: 'Server environment is misconfigured' }, 500);
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Missing authorization token' }, 401);
  }
  const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!jwt) {
    return jsonResponse({ error: 'Missing bearer token' }, 401);
  }

  // 1. Verify caller identity directly via GoTrue using extracted JWT
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const {
    data: { user: caller },
    error: authError,
  } = await adminClient.auth.getUser(jwt);

  if (authError || !caller) {
    return jsonResponse({ error: authError?.message ?? 'Invalid or expired session' }, 401);
  }

  // 2. Verify active owner authorization

  const { data: callerProfile, error: profileError } = await adminClient
    .from('staff_profiles')
    .select('id, role, is_active')
    .eq('id', caller.id)
    .single();

  if (
    profileError ||
    !callerProfile ||
    !callerProfile.is_active ||
    callerProfile.role !== 'owner'
  ) {
    return jsonResponse({ error: 'Forbidden: active owner role required' }, 403);
  }

  let payload: AdminPayload;
  try {
    payload = (await req.json()) as AdminPayload;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body' }, 400);
  }

  if (payload.action === 'create_staff') {
    const email = payload.email?.trim().toLowerCase();
    const fullName = payload.fullName?.trim();
    const password = payload.password;

    if (!email || !email.includes('@')) {
      return jsonResponse({ error: 'Valid email is required' }, 400);
    }
    if (!fullName || fullName.length < 2) {
      return jsonResponse({ error: 'Full name must be at least 2 characters' }, 400);
    }
    if (!password || password.length < 8) {
      return jsonResponse({ error: 'Temporary password must be at least 8 characters' }, 400);
    }
    if (payload.role !== 'manager' && payload.role !== 'staff') {
      return jsonResponse({ error: 'Role must be manager or staff' }, 400);
    }

    const { data: createdUser, error: createError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

    if (createError || !createdUser.user) {
      return jsonResponse({ error: createError?.message ?? 'Failed to create auth user' }, 400);
    }

    const staffId = createdUser.user.id;
    const { error: insertProfileErr } = await adminClient.from('staff_profiles').insert({
      id: staffId,
      full_name: fullName,
      email,
      phone: payload.phone?.trim() || null,
      role: payload.role,
      is_active: true,
    });

    if (insertProfileErr) {
      // Roll back auth user on profile failure
      await adminClient.auth.admin.deleteUser(staffId);
      return jsonResponse({ error: insertProfileErr.message }, 400);
    }

    if (typeof payload.hourlyRate === 'number' && payload.hourlyRate >= 0) {
      await adminClient.from('staff_compensation').upsert({
        staff_id: staffId,
        hourly_rate: Number(payload.hourlyRate.toFixed(2)),
        updated_by: caller.id,
      });
    }

    await adminClient.from('audit_logs').insert({
      actor_id: caller.id,
      action: 'staff_created',
      entity_type: 'staff_profile',
      entity_id: staffId,
      metadata: { email, role: payload.role },
    });

    return jsonResponse({ id: staffId, email, role: payload.role }, 201);
  }

  if (payload.action === 'reset_password') {
    if (!payload.staffId || !payload.newPassword || payload.newPassword.length < 8) {
      return jsonResponse({ error: 'staffId and password (min 8 chars) are required' }, 400);
    }

    const { error: resetErr } = await adminClient.auth.admin.updateUserById(payload.staffId, {
      password: payload.newPassword,
    });

    if (resetErr) {
      return jsonResponse({ error: resetErr.message }, 400);
    }

    await adminClient.from('audit_logs').insert({
      actor_id: caller.id,
      action: 'staff_password_reset',
      entity_type: 'staff_profile',
      entity_id: payload.staffId,
      metadata: {},
    });

    return jsonResponse({ ok: true });
  }

  return jsonResponse({ error: 'Unsupported action' }, 400);
});
