import React, { useState } from 'react';

interface StoryReplyBarProps {
  canReply: boolean;
  isLiked: boolean;
  onToggleLike: () => void;
  onSendReply?: (text: string) => Promise<void> | void;
  onFocusChange?: (focused: boolean) => void;
}

export const StoryReplyBar: React.FC<StoryReplyBarProps> = ({
  canReply,
  isLiked,
  onToggleLike,
  onSendReply,
  onFocusChange,
}) => {
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = replyText.trim();
    if (!clean || !onSendReply || sending) return;
    setSending(true);
    try {
      await onSendReply(clean);
      setReplyText('');
    } finally {
      setSending(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      onClick={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      className="flex items-center gap-2.5 px-4 pt-2"
      style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))' }}
    >
      {canReply && onSendReply ? (
        <input
          type="text"
          value={replyText}
          onChange={(e) => setReplyText(e.target.value)}
          onFocus={() => onFocusChange?.(true)}
          onBlur={() => onFocusChange?.(false)}
          placeholder="Enviar mensagem..."
          aria-label="Responder ao status"
          className="flex-1 min-h-[44px] rounded-full bg-black/55 border border-white/25 px-4 text-sm text-white placeholder:text-white/55 outline-none focus:border-[#ECA413] backdrop-blur-md"
        />
      ) : (
        <div className="flex-1" />
      )}

      {canReply && onSendReply && replyText.trim().length > 0 && (
        <button
          type="submit"
          disabled={sending}
          aria-label="Enviar resposta"
          className="min-w-[44px] min-h-[44px] rounded-full bg-[#ECA413] text-black flex items-center justify-center active:scale-90 transition-transform"
        >
          <span className="material-icons text-xl">send</span>
        </button>
      )}

      <button
        type="button"
        aria-label={isLiked ? 'Remover curtida' : 'Curtir status'}
        onClick={onToggleLike}
        className="min-w-[44px] min-h-[44px] rounded-full bg-black/50 border border-white/20 flex items-center justify-center active:scale-90 transition-transform backdrop-blur-md"
      >
        <span
          className={`material-icons text-2xl ${
            isLiked ? 'text-red-500' : 'text-white'
          }`}
        >
          {isLiked ? 'favorite' : 'favorite_border'}
        </span>
      </button>
    </form>
  );
};
