export type PostCropRatio = '1:1' | '4:5';

export interface SelectedPostMedia {
  blob: Blob;
  previewUrl: string;
  type: 'image' | 'video';
}

export interface NewPostPayload {
  userId: string;
  userMeta?: {
    username?: string;
    name?: string;
    email?: string;
    avatar_url?: string;
    role?: string;
  };
  blob: Blob;
  mediaType: 'image' | 'video';
  caption: string;
  location?: string;
  aspectRatio: PostCropRatio;
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}

export interface PublishedFeedPost {
  id: string;
  userId: string;
  username: string;
  avatarUrl?: string;
  isVerified: boolean;
  location: string;
  imageUrl: string;
  likes: number;
  comments: number;
  caption: string;
  hashtags: string[];
  timeAgo: string;
  isFeature: boolean;
  isLiked: boolean;
  aspect_ratio: PostCropRatio;
}
