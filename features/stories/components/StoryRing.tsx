import React from 'react';
import { ActiveStoryGroup } from '../types/Story';

interface StoryRingProps {
  story: ActiveStoryGroup;
  isMe?: boolean;
  showAddButton?: boolean;
  onPress: () => void;
  onAddPress?: () => void;
  onProfilePress?: () => void;
}

export const StoryRing: React.FC<StoryRingProps> = ({
  story,
  isMe = false,
  showAddButton = false,
  onPress,
  onAddPress,
  onProfilePress,
}) => (
  <div className="flex flex-col items-center gap-1.5 shrink-0">
    <div className="relative w-[72px] h-[72px]">
      <button
        type="button"
        data-testid={`story-item-${story.id}`}
        onClick={onPress}
        aria-label={
          isMe
            ? story.hasNew
              ? 'Ver meu Story'
              : 'Adicionar meu Story'
            : `Ver Story de ${story.username}`
        }
        className={`w-full h-full rounded-full p-[2.5px] cursor-pointer active:scale-95 transition-transform ${
          story.hasNew
            ? 'bg-gradient-to-tr from-[#ECA413] via-[#8B4513] to-[#ECA413]'
            : 'bg-white/10'
        }`}
      >
        <div className="w-full h-full rounded-full border-[3px] border-background-dark overflow-hidden bg-neutral-800">
          <img
            src={story.avatar}
            className="w-full h-full object-cover"
            alt={isMe ? 'Meu Status' : story.username}
            onError={(e) => {
              (e.target as HTMLImageElement).src = `https://ui-avatars.com/api/?name=${encodeURIComponent(story.username || 'User')}&background=random`;
            }}
          />
        </div>
      </button>

      {showAddButton && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onAddPress?.();
          }}
          aria-label="Adicionar novo Story"
          data-testid="story-add-button"
          className="absolute -bottom-2 -right-2 min-w-[44px] min-h-[44px] flex items-end justify-end p-1.5 cursor-pointer z-20 active:scale-90 transition-transform"
        >
          <span className="bg-[#ECA413] w-6 h-6 rounded-full border-[3px] border-background-dark flex items-center justify-center shadow-lg">
            <span className="material-icons text-background-dark text-[16px] font-black leading-none">
              add
            </span>
          </span>
        </button>
      )}
    </div>

    <button
      type="button"
      onClick={onProfilePress}
      aria-label={isMe ? 'Meu Status' : `Perfil de ${story.username}`}
      className={`text-[10px] font-bold tracking-tight cursor-pointer hover:underline ${
        story.hasNew ? 'text-white' : 'opacity-40 text-white'
      }`}
    >
      {isMe ? 'Meu Status' : story.username}
    </button>
  </div>
);
