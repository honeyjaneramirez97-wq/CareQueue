// Supabase Edge Function: admin-create-user
// Securely creates Clinic Staff or Doctor accounts on behalf of an authenticated active Administrator.
// Runtime: Deno (Supabase Edge Functions)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

interface CreateUserPayload {
  fullName?: unknown
  username?: unknown
  email?: unknown
  password?: unknown
  role?: unknown
}

function jsonResponse(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  })
}

const USERNAME_REGEX = /^[a-z0-9._-]{3,50}$/
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

Deno.serve(async (req: Request) => {
  // 1. Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405)
  }

  // 2. Read server-side environment secrets (never exposed to browser)
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(
      { error: 'Server configuration is incomplete.' },
      500,
    )
  }

  // 3. Extract and verify caller JWT
  const authHeader = req.headers.get('Authorization')
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Missing authentication token.' }, 401)
  }

  const token = authHeader.slice('Bearer '.length).trim()
  if (!token) {
    return jsonResponse({ error: 'Invalid authentication token.' }, 401)
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })

  const {
    data: { user: caller },
    error: authError,
  } = await supabaseAdmin.auth.getUser(token)

  if (authError || !caller) {
    return jsonResponse({ error: 'Unauthorized: invalid or expired session.' }, 401)
  }

  // 4. Verify caller's actual database profile (never trust browser-supplied role)
  const { data: callerProfile, error: callerProfileError } = await supabaseAdmin
    .from('profiles')
    .select('id, role, status')
    .eq('id', caller.id)
    .maybeSingle()

  if (callerProfileError) {
    console.error('admin-create-user: caller profile query failed', {
      callerId: caller.id,
      code: callerProfileError.code ?? null,
      message: callerProfileError.message,
    })
    return jsonResponse(
      { error: 'Unable to verify administrator profile. Please try again.' },
      500,
    )
  }

  if (
    !callerProfile ||
    callerProfile.role !== 'admin' ||
    callerProfile.status !== 'active'
  ) {
    console.error('admin-create-user: authorization denied', {
      callerId: caller.id,
      profileFound: Boolean(callerProfile),
      role: callerProfile?.role ?? null,
      status: callerProfile?.status ?? null,
    })
    return jsonResponse(
      { error: 'Forbidden: active Administrator privileges required.' },
      403,
    )
  }

  // 5. Parse and validate request payload
  let payload: CreateUserPayload
  try {
    payload = (await req.json()) as CreateUserPayload
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400)
  }

  const fullName =
    typeof payload.fullName === 'string' ? payload.fullName.trim() : ''
  const username =
    typeof payload.username === 'string'
      ? payload.username.trim().toLowerCase()
      : ''
  const email =
    typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : ''
  const password = typeof payload.password === 'string' ? payload.password : ''
  const role = typeof payload.role === 'string' ? payload.role.trim() : ''

  if (fullName.length < 2 || fullName.length > 100) {
    return jsonResponse(
      { error: 'Full name must be between 2 and 100 characters.' },
      400,
    )
  }

  if (!USERNAME_REGEX.test(username)) {
    return jsonResponse(
      {
        error:
          'Username must be 3–50 characters using lowercase letters, numbers, dots, underscores, or hyphens.',
      },
      400,
    )
  }

  if (!EMAIL_REGEX.test(email) || email.length > 100) {
    return jsonResponse({ error: 'Please provide a valid email address.' }, 400)
  }

  if (password.length < 8 || password.length > 128) {
    return jsonResponse(
      { error: 'Password must be between 8 and 128 characters.' },
      400,
    )
  }

  // Strictly restrict created roles to Clinic Staff and Doctor
  if (role !== 'staff' && role !== 'doctor') {
    return jsonResponse(
      { error: 'Only Clinic Staff (staff) and Doctor (doctor) accounts can be created.' },
      400,
    )
  }

  // 6. Check duplicate username or email in public.profiles using parameterized queries
  const [emailCheck, usernameCheck] = await Promise.all([
    supabaseAdmin
      .from('profiles')
      .select('id')
      .eq('email', email)
      .maybeSingle(),
    supabaseAdmin
      .from('profiles')
      .select('id')
      .eq('username', username)
      .maybeSingle(),
  ])

  if (emailCheck.error || usernameCheck.error) {
    console.error('admin-create-user: duplicate check failed', {
      emailError: emailCheck.error?.code ?? null,
      usernameError: usernameCheck.error?.code ?? null,
    })
    return jsonResponse(
      { error: 'Unable to validate account uniqueness. Please try again.' },
      500,
    )
  }

  if (emailCheck.data || usernameCheck.data) {
    return jsonResponse(
      { error: 'An account with this email or username already exists.' },
      409,
    )
  }

  // 7. Create Auth user (triggers handle_new_user creating profiles row with role='patient')
  const { data: createdAuth, error: createAuthError } =
    await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        username,
      },
    })

  if (createAuthError || !createdAuth.user) {
    return jsonResponse(
      {
        error:
          createAuthError?.message ||
          'Unable to create authentication account.',
      },
      400,
    )
  }

  const newUserId = createdAuth.user.id

  // 8. Promote the newly created profile to the validated role using service_role
  const { data: updatedProfile, error: updateProfileError } = await supabaseAdmin
    .from('profiles')
    .update({
      full_name: fullName,
      username,
      role,
      status: 'active',
    })
    .eq('id', newUserId)
    .select('id, full_name, username, email, role, status, created_at, updated_at')
    .single()

  if (updateProfileError || !updatedProfile) {
    // Roll back partially created Auth user to avoid orphaned records
    const { error: rollbackError } =
      await supabaseAdmin.auth.admin.deleteUser(newUserId)
    if (rollbackError) {
      console.error('admin-create-user: rollback deleteUser failed', {
        userId: newUserId,
        status: rollbackError.status ?? 'unknown',
      })
    }
    return jsonResponse(
      {
        error:
          'Failed to finalize user profile. Account creation was rolled back.',
      },
      500,
    )
  }

  return jsonResponse({ profile: updatedProfile }, 201)
})
