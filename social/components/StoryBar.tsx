import React from 'react';
import { StoryRing } from '../../features/stories';
import { Story } from '../types';

const MAX_STORIES_PER_USER = 5;

interface StoryBarProps {
  stories: Story[];
  user: any;
  onMePress: () => void;
  onStoryPress: (index: number) => void;
  onProfilePress: (username: string) => void;
}

export const StoryBar: React.FC<StoryBarProps> = ({
  stories,
  user,
  onMePress,
  onStoryPress,
  onProfilePress,
}) => {
  const myStoryIndex = stories.findIndex((s) => Boolean(user?.id) && s.id === user.id);
  const myActiveStory = myStoryIndex >= 0 ? stories[myStoryIndex] : undefined;
  const myStoryCount = myActiveStory?.items?.length || 0;
  const canAddMore = myStoryCount < MAX_STORIES_PER_USER;

  const meStory: Story = {
    id: user?.id || 'me',
    username: user?.username || 'meu-perfil',
    avatar:
      user?.avatar_url ||
      `https://ui-avatars.com/api/?name=${user?.name || 'User'}&background=random`,
    items: myActiveStory?.items || [],
    hasNew: Boolean(myActiveStory && myStoryCount > 0),
  };

  const handleAvatarPress = () => {
    if (meStory.hasNew && myStoryIndex >= 0) {
      onStoryPress(myStoryIndex);
      return;
    }
    onMePress();
  };

  const handleAddPress = () => {
    if (canAddMore) {
      onMePress();
    }
  };

  return (
    <div className="py-4 overflow-x-auto hide-scrollbar whitespace-nowrap border-b border-white/5">
      <div className="flex gap-4 px-6">
        <StoryRing
          story={meStory}
          isMe
          showAddButton={canAddMore}
          onPress={handleAvatarPress}
          onAddPress={handleAddPress}
          onProfilePress={() => onProfilePress(meStory.username)}
        />
        {stories
          .filter((s) => s.id !== user?.id && s.items && s.items.length > 0)
          .map((story) => (
            <StoryRing
              key={story.id}
              story={story}
              onPress={() => onStoryPress(stories.indexOf(story))}
              onProfilePress={() => onProfilePress(story.username)}
            />
          ))}
      </div>
    </div>
  );
};
