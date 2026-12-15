import React from 'react';

interface StoryProgressBarProps {
  total: number;
  activeIndex: number;
  progressPct: number;
}

export const StoryProgressBar: React.FC<StoryProgressBarProps> = ({
  total,
  activeIndex,
  progressPct,
}) => {
  return (
    <div className="flex gap-1.5 w-full" role="progressbar" aria-valuenow={Math.round(progressPct)}>
      {Array.from({ length: Math.max(1, total) }).map((_, idx) => {
        const width =
          idx < activeIndex ? '100%' : idx === activeIndex ? `${progressPct}%` : '0%';
        return (
          <div
            key={idx}
            className="flex-1 h-[3px] rounded-full bg-white/25 overflow-hidden"
          >
            <div
              className="h-full bg-[#ECA413] transition-[width] duration-75 ease-linear"
              style={{ width }}
            />
          </div>
        );
      })}
    </div>
  );
};
