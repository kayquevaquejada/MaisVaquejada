import {
  MediaFilterId,
  MediaKind,
  MediaOverlayLayer,
  SelectedLocation,
} from '../../../shared/media';

export interface StoryMediaItem {
  id: string;
  userId: string;
  mediaUrl: string;
  mediaType: MediaKind;
  durationSeconds: number;
  width: number | null;
  height: number | null;
  storagePath: string | null;
  filterId: MediaFilterId;
  overlays: MediaOverlayLayer[];
  location: SelectedLocation | null;
  createdAt: string;
  expiresAt: string;
  viewsCount: number;
  isActive: boolean;
  isViewed: boolean;
}

export interface StoryGroup {
  userId: string;
  username: string;
  avatarUrl: string;
  items: StoryMediaItem[];
  hasUnviewed: boolean;
  latestCreatedAt: string;
  isAd?: boolean;
  campaign?: Record<string, unknown>;
}

export interface StoryDraftMedia {
  blob: Blob;
  previewUrl: string;
  mediaType: MediaKind;
  width: number;
  height: number;
  durationSeconds: number;
}

export interface StoryViewerEntry {
  viewerId: string;
  username: string;
  name: string;
  avatarUrl: string | null;
  viewedAt: string;
}

export interface StoryPublishAuthorMeta {
  userId: string;
  username?: string;
  name?: string;
  avatarUrl?: string;
}
