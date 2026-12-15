import React from 'react';
import { StoryGroup, StoryRing } from '../../features/stories';

export interface StoryBarEntry {
  userId: string;
  username: string;
  avatarUrl: string;
  hasUnviewed: boolean;
  itemsCount: number;
  isAd?: boolean;
}

interface StoryBarProps {
  groups: StoryGroup[];
  loading?: boolean;
  user: {
    id?: string;
    username?: string;
    name?: string;
    avatar_url?: string;
  } | null;
  onMePress: () => void;
  onStoryPress: (index: number) => void;
}

export const StoryBar: React.FC<StoryBarProps> = ({
  groups,
  loading = false,
  user,
  onMePress,
  onStoryPress,
}) => {
  const myIndex = groups.findIndex(
    (g) => !g.isAd && Boolean(user?.id) && g.userId === user?.id
  );
  const myGroup = myIndex >= 0 ? groups[myIndex] : undefined;
  const myAvatar =
    user?.avatar_url ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.name || user?.username || 'Vaqueiro')}&background=random`;

  if (loading && groups.length === 0) {
    return (
      <div className="py-4 overflow-x-auto hide-scrollbar whitespace-nowrap border-b border-white/5">
        <div className="flex gap-4 px-6">
          {[0, 1, 2, 3].map((n) => (
            <div key={n} className="flex flex-col items-center gap-1.5 w-[72px] shrink-0">
              <div className="w-[64px] h-[64px] rounded-full bg-white/10 animate-pulse" />
              <div className="w-12 h-2.5 rounded-full bg-white/10 animate-pulse" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="py-4 overflow-x-auto hide-scrollbar whitespace-nowrap border-b border-white/5">
      <div className="flex gap-4 px-6">
        <StoryRing
          isMe
          username={user?.username || 'Meu Status'}
          avatarUrl={myAvatar}
          hasActiveStory={Boolean(myGroup && myGroup.items.length > 0)}
          hasUnviewed={Boolean(myGroup?.hasUnviewed)}
          activeCount={myGroup?.items.length || 0}
          onPress={() => {
            if (myGroup && myGroup.items.length > 0 && myIndex >= 0) {
              onStoryPress(myIndex);
            } else {
              onMePress();
            }
          }}
          onAddPress={onMePress}
        />

        {groups
          .map((group, index) => ({ group, index }))
          .filter(({ group }) => group.isAd || (group.userId !== user?.id && group.items.length > 0))
          .map(({ group, index }) => (
            <StoryRing
              key={group.userId}
              username={group.username}
              avatarUrl={group.avatarUrl}
              hasActiveStory
              hasUnviewed={group.hasUnviewed}
              onPress={() => onStoryPress(index)}
            />
          ))}
      </div>
    </div>
  );
};
