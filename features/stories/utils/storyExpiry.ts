import { STORY_TTL_MS } from '../constants';
import { StoryGroup, StoryMediaItem } from '../types/story.types';

export function computeStoryExpiresAtUtc(createdAtIso: string): string {
  const createdMs = new Date(createdAtIso).getTime();
  const baseMs = Number.isFinite(createdMs) ? createdMs : Date.now();
  return new Date(baseMs + STORY_TTL_MS).toISOString();
}

export function isStoryExpired(expiresAtIso: string, nowMs: number = Date.now()): boolean {
  const expMs = new Date(expiresAtIso).getTime();
  if (!Number.isFinite(expMs)) return true;
  return expMs <= nowMs;
}

export function formatStoryElapsed(createdAtIso: string, nowMs: number = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(createdAtIso).getTime()) / 1000));
  if (diffSec < 60) return 'Agora';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  return `${diffHours} h`;
}

export function computeGroupHasUnviewed(items: StoryMediaItem[]): boolean {
  return items.some((item) => !item.isViewed);
}

/**
 * Ordenação obrigatória da barra de stories na Home:
 * 1º "Meu Status" (quando existente)
 * 2º Grupos com stories NÃO vistos (mais recente primeiro)
 * 3º Grupos com todos os stories já vistos (mais recente primeiro)
 */
export function sortStoryGroups(
  groups: StoryGroup[],
  currentUserId?: string | null
): StoryGroup[] {
  return [...groups].sort((a, b) => {
    const aIsMe = Boolean(currentUserId && a.userId === currentUserId);
    const bIsMe = Boolean(currentUserId && b.userId === currentUserId);
    if (aIsMe !== bIsMe) return aIsMe ? -1 : 1;

    if (a.hasUnviewed !== b.hasUnviewed) {
      return a.hasUnviewed ? -1 : 1;
    }

    return new Date(b.latestCreatedAt).getTime() - new Date(a.latestCreatedAt).getTime();
  });
}
