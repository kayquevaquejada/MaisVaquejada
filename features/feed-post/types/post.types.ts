import {
  CropAspectRatio,
  MediaFilterId,
  MediaKind,
  MediaOverlayLayer,
  SelectedLocation,
} from '../../../shared/media';

export interface FeedMediaDraft {
  id: string;
  sourceBlob: Blob;
  sourcePreviewUrl: string;
  mediaType: MediaKind;
  width: number;
  height: number;
  durationSeconds: number;
  thumbnailPreviewUrl: string;
  aspectRatio: CropAspectRatio;
  filterId: MediaFilterId;
  overlays: MediaOverlayLayer[];
  editedBlob?: Blob;
  editedPreviewUrl?: string;
}

export interface PreparedFeedMedia {
  blob: Blob;
  thumbnailBlob: Blob | null;
  mediaType: MediaKind;
  aspectRatio: CropAspectRatio;
  width: number;
  height: number;
  durationSeconds: number;
  order: number;
  filterId: MediaFilterId;
  overlays: MediaOverlayLayer[];
}

export interface FeedMediaPublishedItem {
  url: string;
  storagePath: string | null;
  thumbnailUrl: string | null;
  type: MediaKind;
  aspectRatio: CropAspectRatio;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  order: number;
  filterId: MediaFilterId;
  overlays: MediaOverlayLayer[];
}

export interface PublishedPostItem {
  id: string;
  userId: string;
  username: string;
  avatarUrl?: string;
  isVerified: boolean;
  location: string;
  imageUrl: string;
  mediaType: MediaKind;
  mediaItems: FeedMediaPublishedItem[];
  likes: number;
  comments: number;
  caption: string;
  hashtags: string[];
  timeAgo: string;
  createdAt: string;
  isLiked: boolean;
  aspect_ratio?: CropAspectRatio;
  filter_id?: MediaFilterId;
  overlays_json?: MediaOverlayLayer[];
}

export interface FeedComposerSubmitPayload {
  items: FeedMediaDraft[];
  caption: string;
  location: SelectedLocation | null;
}

export type BackgroundUploadPhase = 'idle' | 'uploading' | 'error';

export interface FeedBackgroundUploadState {
  phase: BackgroundUploadPhase;
  progress: number;
  errorMessage: string | null;
  previewThumbUrl: string | null;
}
