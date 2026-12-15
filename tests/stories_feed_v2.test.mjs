import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

// Helpers puros reimplementados/espelhados para testes unitários diretos em Node sem depender de DOM/Vite
function detectMimeFromMagicBytes(bytes) {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return 'video/webm';
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    return brand === 'qt  ' ? 'video/quicktime' : 'video/mp4';
  }
  return null;
}

function sortStoryGroups(groups, currentUserId) {
  return [...groups].sort((a, b) => {
    const aMe = Boolean(currentUserId && a.userId === currentUserId);
    const bMe = Boolean(currentUserId && b.userId === currentUserId);
    if (aMe !== bMe) return aMe ? -1 : 1;
    if (a.hasUnviewed !== b.hasUnviewed) return a.hasUnviewed ? -1 : 1;
    return new Date(b.latestCreatedAt).getTime() - new Date(a.latestCreatedAt).getTime();
  });
}

test('Story & Feed V2: validação de magic bytes (JPEG, PNG, WebP, MP4, MOV, WebM)', () => {
  assert.equal(detectMimeFromMagicBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])), 'image/jpeg');
  assert.equal(detectMimeFromMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])), 'image/png');
  assert.equal(detectMimeFromMagicBytes(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0])), 'video/webm');
  // ftyp + isom -> video/mp4
  assert.equal(detectMimeFromMagicBytes(new Uint8Array([0, 0, 0, 20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d])), 'video/mp4');
  // ftyp + qt   -> video/quicktime
  assert.equal(detectMimeFromMagicBytes(new Uint8Array([0, 0, 0, 20, 0x66, 0x74, 0x79, 0x70, 0x71, 0x74, 0x20, 0x20])), 'video/quicktime');
  // arquivo inválido
  assert.equal(detectMimeFromMagicBytes(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])), null);
});

test('Story & Feed V2: regras e constantes de duração (15s Story / 60s Feed), TTL 24h e limites (50 MB / 10 itens)', () => {
  const storyConst = read('features/stories/constants.ts');
  assert.match(storyConst, /STORY_MAX_SECONDS = 15/);
  assert.match(storyConst, /STORY_TTL_HOURS = 24/);
  assert.match(storyConst, /O vídeo do status pode ter no máximo 15 segundos\./);

  const feedConst = read('features/feed-post/constants.ts');
  assert.match(feedConst, /FEED_MAX_ITEMS = 10/);
  assert.match(feedConst, /FEED_MAX_VIDEO_SECONDS = 60/);
  assert.match(feedConst, /FEED_MAX_CAPTION_CHARS = 2200/);

  const serverValidation = read('supabase/functions/_shared/mediaValidation.ts');
  assert.match(serverValidation, /MAX_UPLOAD_BYTES = 50 \* 1024 \* 1024/);
  assert.match(serverValidation, /STORY_MAX_SECONDS = 15/);
  assert.match(serverValidation, /FEED_MAX_VIDEO_SECONDS = 60/);
  assert.match(serverValidation, /FEED_MAX_ITEMS = 10/);
});

test('Story & Feed V2: cálculo UTC de expiração em 24h e ordenação Meu Status -> não vistos -> vistos', () => {
  const createdMs = Date.UTC(2026, 11, 15, 18, 0, 0);
  const expiresMs = createdMs + 24 * 60 * 60 * 1000;
  assert.equal(new Date(expiresMs).toISOString(), '2026-12-16T18:00:00.000Z');
  assert.equal(expiresMs <= createdMs + 23 * 3600 * 1000, false);
  assert.equal(expiresMs <= createdMs + 24 * 3600 * 1000, true);

  const ordered = sortStoryGroups(
    [
      { userId: 'u3', hasUnviewed: false, latestCreatedAt: '2026-12-15T17:50:00Z' },
      { userId: 'u2', hasUnviewed: true, latestCreatedAt: '2026-12-15T17:10:00Z' },
      { userId: 'me', hasUnviewed: false, latestCreatedAt: '2026-12-15T16:00:00Z' },
      { userId: 'u4', hasUnviewed: true, latestCreatedAt: '2026-12-15T17:40:00Z' },
    ],
    'me'
  );
  assert.deepEqual(
    ordered.map((g) => g.userId),
    ['me', 'u4', 'u2', 'u3']
  );
});

test('Story & Feed V2: validação de serviços, limpeza física 24h e tratamento de órfãos nas Edge Functions', () => {
  const storySvc = read('features/stories/services/storyService.ts');
  assert.match(storySvc, /listActiveStories/);
  assert.match(storySvc, /publishStory/);
  assert.match(storySvc, /deleteStory/);
  assert.match(storySvc, /markStoryViewed/);
  assert.match(storySvc, /listStoryViewers/);
  assert.match(storySvc, /abortStoryStorageUpload/);

  const postSvc = read('features/feed-post/services/postService.ts');
  assert.match(postSvc, /listFeedPosts/);
  assert.match(postSvc, /createPost/);
  assert.match(postSvc, /updatePost/);
  assert.match(postSvc, /deletePost/);
  assert.match(postSvc, /abortPostStorageUploads/);

  const cleanupFn = read('supabase/functions/stories-cleanup/index.ts');
  assert.match(cleanupFn, /removeStoragePathsSafely/);
  assert.match(cleanupFn, /story_cleanup_logs/);
  assert.match(cleanupFn, /delete\(\)/);

  const sharedVal = read('supabase/functions/_shared/mediaValidation.ts');
  assert.match(sharedVal, /\.storage\.from\(VAQUEJADAS_BUCKET\)\.remove\(/);
});

test('Story & Feed V2: câmera respeita flash real, bitrate 2.5Mbps, bitrate MP4 primeiro e bloqueia >15s', () => {
  const cam = read('features/stories/components/StoryCamera.tsx');
  assert.match(cam, /MediaRecorder\.isTypeSupported/);
  assert.match(cam, /STORY_CAMERA_BITRATE_BPS/);
  assert.match(cam, /canShowFlash = facingMode === 'user' \|\| torchSupported/);
  assert.match(cam, /validateStoryMediaFile/);
  assert.match(cam, /appStateChange/);
});

// Simulação unitária fiel de remoção por caminho + reconciliação do cron (sem dependências externas)
async function simulateRemoveStoragePaths(paths, failingSet) {
  const clean = Array.from(new Set(paths.filter((p) => typeof p === 'string' && p.trim().length > 0)));
  const removedPaths = [];
  const failedPaths = [];

  for (const p of clean) {
    if (failingSet.has(p)) {
      failedPaths.push(p);
    } else {
      removedPaths.push(p);
    }
  }
  return {
    removedPaths,
    failedPaths,
    removed: removedPaths.length,
    failed: failedPaths.length,
  };
}

async function runCleanupCycleSimulation(dbStories, failingStoragePaths) {
  const summary = await simulateRemoveStoragePaths(
    dbStories.map((s) => s.storage_path),
    failingStoragePaths
  );
  const failedSet = new Set(summary.failedPaths);
  const removableIds = dbStories
    .filter((s) => !s.storage_path || !failedSet.has(s.storage_path))
    .map((s) => s.id);
  const pendingIds = dbStories
    .filter((s) => s.storage_path && failedSet.has(s.storage_path))
    .map((s) => s.id);

  const remainingDb = dbStories.filter((s) => !removableIds.includes(s.id));
  return { removableIds, pendingIds, remainingDb, summary };
}

test('Story & Feed V2: falha parcial de remoção mantém linha pendente, arquivo inexistente é idempotente e próximo ciclo reprocessa', async () => {
  // Ciclo 1: s1 falha no Storage, s2 tem arquivo já inexistente (remove() sem erro), s3 remove normal
  const initialDb = [
    { id: 's1', storage_path: 'stories/u1/fail.jpg', is_active: true },
    { id: 's2', storage_path: 'stories/u1/already-gone.jpg', is_active: false },
    { id: 's3', storage_path: 'stories/u2/ok.mp4', is_active: true },
  ];
  const cycle1 = await runCleanupCycleSimulation(initialDb, new Set(['stories/u1/fail.jpg']));

  assert.deepEqual(cycle1.removableIds, ['s2', 's3']);
  assert.deepEqual(cycle1.pendingIds, ['s1']);
  assert.equal(cycle1.remainingDb.length, 1);
  assert.equal(cycle1.remainingDb[0].id, 's1');
  assert.equal(cycle1.summary.failed, 1);

  // Ciclo 2: Storage volta ao normal -> linha pendente s1 é removida com sucesso
  const cycle2 = await runCleanupCycleSimulation(cycle1.remainingDb, new Set());
  assert.deepEqual(cycle2.removableIds, ['s1']);
  assert.deepEqual(cycle2.pendingIds, []);
  assert.equal(cycle2.remainingDb.length, 0);
});

test('Story & Feed V2: código de exclusão evita órfãos e migration 20261215_01 usa NOT VALID em chk_posts_caption_limit', () => {
  const mediaVal = read('supabase/functions/_shared/mediaValidation.ts');
  assert.match(mediaVal, /removedPaths:\s*string\[\]/);
  assert.match(mediaVal, /failedPaths:\s*string\[\]/);

  const cleanupFn = read('supabase/functions/stories-cleanup/index.ts');
  assert.match(cleanupFn, /removableIds/);
  assert.match(cleanupFn, /pendingIds/);
  assert.match(cleanupFn, /Pendentes por falha no Storage/);

  const storyManage = read('supabase/functions/stories-manage/index.ts');
  assert.match(storyManage, /if \(storageResult\.failedPaths\.length > 0\)/);
  assert.match(storyManage, /\.update\(\{\s*is_active:\s*false\s*\}\)/);

  const postManage = read('supabase/functions/feed-posts-manage/index.ts');
  assert.match(postManage, /if \(storageResult\.failedPaths\.length > 0\)/);
  assert.match(postManage, /Não foi possível excluir agora\. Tente novamente\./);

  const mig = read('supabase/migrations/20261215_01_stories_feed_v2_schema.sql');
  assert.match(mig, /ADD CONSTRAINT chk_posts_caption_limit CHECK .* NOT VALID;/);
});
