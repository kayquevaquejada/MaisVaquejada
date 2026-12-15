import React from 'react';
import { MAX_STORIES_PER_USER } from '../constants';

interface StoryRingProps {
  username: string;
  avatarUrl: string;
  hasActiveStory: boolean;
  hasUnviewed: boolean;
  activeCount?: number;
  isMe?: boolean;
  onPress: () => void;
  onAddPress?: () => void;
}

export const StoryRing: React.FC<StoryRingProps> = ({
  username,
  avatarUrl,
  hasActiveStory,
  hasUnviewed,
  activeCount = 0,
  isMe = false,
  onPress,
  onAddPress,
}) => {
  const canAddMore = isMe && activeCount < MAX_STORIES_PER_USER;

  const ringClass = !hasActiveStory
    ? 'border border-white/15 p-[2px]'
    : hasUnviewed
      ? 'bg-gradient-to-tr from-[#ECA413] via-[#F59E0B] to-[#D97706] p-[2.5px]'
      : 'bg-neutral-600/70 p-[2px]';

  return (
    <div className="flex flex-col items-center gap-1.5 shrink-0 w-[72px]">
      <div className="relative">
        <button
          type="button"
          aria-label={
            isMe
              ? hasActiveStory
                ? 'Visualizar meu status'
                : 'Adicionar status'
              : `Ver status de ${username}`
          }
          onClick={onPress}
          className={`w-[64px] h-[64px] rounded-full ${ringClass} transition-transform active:scale-95 flex items-center justify-center`}
        >
          <div className="w-full h-full rounded-full bg-[#0F0A05] p-[2px] overflow-hidden">
            <img
              src={avatarUrl}
              alt={isMe ? 'Meu Status' : username}
              className="w-full h-full rounded-full object-cover bg-neutral-800"
            />
          </div>
        </button>

        {canAddMore && onAddPress && (
          <button
            type="button"
            aria-label="Publicar novo status"
            onClick={(e) => {
              e.stopPropagation();
              onAddPress();
            }}
            className="absolute -bottom-1 -right-1 min-w-[28px] min-h-[28px] w-7 h-7 rounded-full bg-[#ECA413] text-[#0F0A05] border-2 border-[#0F0A05] flex items-center justify-center shadow-lg active:scale-90 transition-transform"
          >
            <span className="material-icons text-[16px] font-black leading-none">add</span>
          </button>
        )}
      </div>

      <span className="text-[11px] font-bold text-white/80 truncate max-w-[70px] text-center">
        {isMe ? 'Meu Status' : username.replace(/^@/, '')}
      </span>
    </div>
  );
};
