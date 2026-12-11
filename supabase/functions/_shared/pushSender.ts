import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.48.0';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
};

export interface DeviceTokenRow {
  id: string;
  user_id: string;
  token: string;
  platform: 'ios' | 'android' | 'web';
}

export interface PushMessageInput {
  title: string;
  body: string;
  imageUrl?: string | null;
  androidChannelId?: string;
  data: Record<string, string>;
}

export interface BatchSendSummary {
  totalTargets: number;
  delivered: number;
  failed: number;
  tokensRemoved: number;
}

export function createServiceClient() {
  return createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  );
}

export async function verifyAdminCaller(req: Request, supabaseClient: any): Promise<{ userId: string } | Response> {
  const authHeader = req.headers.get('Authorization') || '';
  const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();

  if (!jwt) {
    return new Response(JSON.stringify({ error: 'Token de autenticação ausente.' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 401,
    });
  }

  const { data: authData, error: authErr } = await supabaseClient.auth.getUser(jwt);
  if (authErr || !authData?.user?.id) {
    return new Response(JSON.stringify({ error: 'Sessão inválida ou expirada.' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 401,
    });
  }

  const callerId = authData.user.id;
  const { data: profile, error: profErr } = await supabaseClient
    .from('profiles')
    .select('id, role, admin_eventos, is_blocked')
    .eq('id', callerId)
    .maybeSingle();

  const isAdmin =
    !profErr &&
    profile &&
    !profile.is_blocked &&
    (profile.role === 'ADMIN' || profile.role === 'ADMIN_MASTER' || profile.admin_eventos === true);

  if (!isAdmin) {
    return new Response(JSON.stringify({ error: 'Apenas administradores podem executar esta ação.' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 403,
    });
  }

  return { userId: callerId };
}

function base64UrlEncode(input: string | Uint8Array): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

function decodePemToDer(pem: string, label: string): ArrayBuffer {
  const cleaned = pem
    .replace(/\\n/g, '\n')
    .replace(new RegExp(`-----BEGIN ${label}-----`, 'g'), '')
    .replace(new RegExp(`-----END ${label}-----`, 'g'), '')
    .replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function getFcmAccessToken(serviceAccount: any): Promise<string> {
  const { client_email, private_key } = serviceAccount || {};
  if (!client_email || !private_key) {
    throw new Error('FCM_SERVICE_ACCOUNT inválido (client_email/private_key ausentes).');
  }

  const now = Math.floor(Date.now() / 1000);
  const headerB64 = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payloadB64 = base64UrlEncode(
    JSON.stringify({
      iss: client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })
  );

  const signingInput = `${headerB64}.${payloadB64}`;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    decodePemToDer(private_key, 'PRIVATE KEY'),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(signingInput));
  const jwt = `${signingInput}.${base64UrlEncode(new Uint8Array(sig))}`;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });
  if (!res.ok) {
    throw new Error(`Erro OAuth2 FCM: ${await res.text()}`);
  }
  const data = await res.json();
  return data.access_token;
}

async function getApnsJwt(): Promise<{ jwt: string; bundleId: string } | null> {
  const keyId = Deno.env.get('APNS_KEY_ID');
  const teamId = Deno.env.get('APNS_TEAM_ID');
  const p8 = Deno.env.get('APNS_P8_KEY');
  const bundleId = Deno.env.get('APNS_BUNDLE_ID') || 'com.maisvaquejada.app';

  if (!keyId || !teamId || !p8) return null;

  const headerB64 = base64UrlEncode(JSON.stringify({ alg: 'ES256', kid: keyId }));
  const payloadB64 = base64UrlEncode(JSON.stringify({ iss: teamId, iat: Math.floor(Date.now() / 1000) }));
  const signingInput = `${headerB64}.${payloadB64}`;

  const key = await crypto.subtle.importKey(
    'pkcs8',
    decodePemToDer(p8, 'PRIVATE KEY'),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    new TextEncoder().encode(signingInput)
  );
  return { jwt: `${signingInput}.${base64UrlEncode(new Uint8Array(sig))}`, bundleId };
}

async function fetchWithRetry(url: string, init: RequestInit, maxAttempts = 3): Promise<Response> {
  let attempt = 0;
  let lastError: any = null;
  while (attempt < maxAttempts) {
    try {
      const res = await fetch(url, init);
      if (res.status < 500 && res.status !== 429) {
        return res;
      }
      lastError = new Error(`HTTP ${res.status}`);
    } catch (err) {
      lastError = err;
    }
    attempt += 1;
    const delayMs = Math.min(2000, 250 * Math.pow(2, attempt));
    await new Promise((r) => setTimeout(r, delayMs));
  }
  throw lastError || new Error('Falha após tentativas de envio.');
}

async function sendToFcm(
  token: string,
  msg: PushMessageInput,
  projectId: string,
  accessToken: string
): Promise<{ ok: boolean; removeToken: boolean }> {
  const payload: any = {
    message: {
      token,
      notification: {
        title: msg.title,
        body: msg.body,
        ...(msg.imageUrl ? { image: msg.imageUrl } : {}),
      },
      data: msg.data,
      android: {
        priority: 'HIGH',
        notification: {
          channel_id: msg.androidChannelId || 'novas_vaquejadas',
          sound: 'default',
          icon: 'ic_launcher',
          ...(msg.imageUrl ? { image: msg.imageUrl } : {}),
        },
      },
    },
  };

  const res = await fetchWithRetry(`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });

  if (res.ok) return { ok: true, removeToken: false };
  const errBody = await res.json().catch(() => ({}));
  const status = errBody?.error?.status || '';
  const detailErr = JSON.stringify(errBody);
  const removeToken =
    res.status === 404 ||
    status === 'UNREGISTERED' ||
    detailErr.includes('UNREGISTERED') ||
    detailErr.includes('not a valid FCM registration token');
  return { ok: false, removeToken };
}

async function sendToApns(
  token: string,
  msg: PushMessageInput,
  apnsAuth: { jwt: string; bundleId: string },
  sandbox = false
): Promise<{ ok: boolean; removeToken: boolean }> {
  const host = sandbox ? 'https://api.sandbox.push.apple.com' : 'https://api.push.apple.com';
  const apnsPayload = {
    aps: {
      alert: {
        title: msg.title,
        body: msg.body,
      },
      sound: 'default',
      badge: 1,
      'mutable-content': msg.imageUrl ? 1 : 0,
    },
    ...(msg.imageUrl ? { imageUrl: msg.imageUrl } : {}),
    ...msg.data,
  };

  const res = await fetchWithRetry(`${host}/3/device/${token}`, {
    method: 'POST',
    headers: {
      authorization: `bearer ${apnsAuth.jwt}`,
      'apns-topic': apnsAuth.bundleId,
      'apns-push-type': 'alert',
      'apns-priority': '10',
      'content-type': 'application/json',
    },
    body: JSON.stringify(apnsPayload),
  });

  if (res.ok) return { ok: true, removeToken: false };
  const errBody = await res.json().catch(() => ({}));
  const reason = errBody?.reason || '';
  const removeToken = res.status === 410 || reason === 'BadDeviceToken' || reason === 'Unregistered';
  return { ok: false, removeToken };
}

export async function sendPushInBatches(
  supabaseClient: any,
  tokens: DeviceTokenRow[],
  buildMessageForUser: (row: DeviceTokenRow) => PushMessageInput,
  batchSize = 500
): Promise<BatchSendSummary> {
  const summary: BatchSendSummary = {
    totalTargets: tokens.length,
    delivered: 0,
    failed: 0,
    tokensRemoved: 0,
  };

  if (tokens.length === 0) return summary;

  const fcmRaw = Deno.env.get('FCM_SERVICE_ACCOUNT');
  let fcmProjectId = '';
  let fcmAccessToken = '';
  if (fcmRaw) {
    const sa = JSON.parse(fcmRaw);
    fcmProjectId = sa.project_id;
    fcmAccessToken = await getFcmAccessToken(sa);
  }

  const apnsAuth = await getApnsJwt();
  const apnsSandbox = Deno.env.get('APNS_USE_SANDBOX') === 'true';
  const tokensToDelete: string[] = [];

  for (let i = 0; i < tokens.length; i += batchSize) {
    const chunk = tokens.slice(i, i + batchSize);
    const results = await Promise.all(
      chunk.map(async (row) => {
        try {
          const msg = buildMessageForUser(row);
          if (row.platform === 'ios') {
            if (apnsAuth) {
              return await sendToApns(row.token, msg, apnsAuth, apnsSandbox);
            }
            if (fcmAccessToken && fcmProjectId) {
              return await sendToFcm(row.token, msg, fcmProjectId, fcmAccessToken);
            }
            return { ok: false, removeToken: false };
          }

          if (fcmAccessToken && fcmProjectId) {
            return await sendToFcm(row.token, msg, fcmProjectId, fcmAccessToken);
          }
          return { ok: false, removeToken: false };
        } catch (err) {
          console.error('[pushSender] Erro no envio para token:', row.id, err);
          return { ok: false, removeToken: false };
        }
      })
    );

    results.forEach((r, idx) => {
      if (r.ok) summary.delivered += 1;
      else summary.failed += 1;
      if (r.removeToken) tokensToDelete.push(chunk[idx].token);
    });
  }

  if (tokensToDelete.length > 0) {
    const uniqueInvalid = Array.from(new Set(tokensToDelete));
    await supabaseClient.from('device_tokens').delete().in('token', uniqueInvalid);
    await supabaseClient.from('push_tokens').update({ is_active: false }).in('token', uniqueInvalid);
    summary.tokensRemoved = uniqueInvalid.length;
  }

  return summary;
}
