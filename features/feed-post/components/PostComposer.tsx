import React, { useEffect, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  EditedMediaResult,
  PermissionExplainerModal,
  SelectedLocation,
} from '../../../shared/media';
import { useMediaPicker } from '../hooks/useMediaPicker';
import { FeedComposerSubmitPayload, FeedMediaDraft } from '../types/post.types';
import { CaptionInput } from './CaptionInput';
import { LocationPicker } from './LocationPicker';
import { MediaCarouselPreview } from './MediaCarouselPreview';
import { MediaPicker } from './MediaPicker';
import { PostEditor } from './PostEditor';

interface PostComposerProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmitBackground: (payload: FeedComposerSubmitPayload) => void;
}

type ComposerStep = 'PICK' | 'EDIT' | 'CAPTION';

export const PostComposer: React.FC<PostComposerProps> = ({
  isOpen,
  onClose,
  onSubmitBackground,
}) => {
  const picker = useMediaPicker();
  const [step, setStep] = useState<ComposerStep>('PICK');
  const [editIndex, setEditIndex] = useState(0);
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState<SelectedLocation | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [submittingLock, setSubmittingLock] = useState(false);

  // Primeira abertura verifica permissão de fotos antes de mostrar seletor
  useEffect(() => {
    if (!isOpen) return;
    setStep('PICK');
    setEditIndex(0);
    setCaption('');
    setLocation(null);
    setConfirmDiscardOpen(false);
    setSubmittingLock(false);
    void picker.ensurePermissionAndRun('photos', () => {
      // Permissão já concedida: permanece direto no MediaPicker
    });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !Capacitor.isNativePlatform()) return;
    let handle: { remove: () => Promise<void> } | null = null;
    void CapApp.addListener('backButton', () => {
      if (step === 'CAPTION') {
        setStep('EDIT');
      } else if (step === 'EDIT') {
        setStep('PICK');
      } else if (picker.items.length > 0 || caption.trim().length > 0) {
        setConfirmDiscardOpen(true);
      } else {
        picker.clearAll();
        onClose();
      }
    }).then((h) => {
      handle = h;
    });
    return () => {
      void handle?.remove();
    };
  }, [isOpen, step, picker.items.length, caption, onClose]);

  if (!isOpen) return null;

  const hasDraftContent = picker.items.length > 0 || caption.trim().length > 0;

  const handleRequestClose = () => {
    if (hasDraftContent) {
      setConfirmDiscardOpen(true);
      return;
    }
    picker.clearAll();
    onClose();
  };

  const handleSaveEditedSlide = (
    idx: number,
    edited: EditedMediaResult,
    moveToCaption: boolean
  ) => {
    const target = picker.items[idx];
    if (target) {
      if (target.editedPreviewUrl && target.editedPreviewUrl !== edited.previewUrl) {
        URL.revokeObjectURL(target.editedPreviewUrl);
      }
      const nextItem: FeedMediaDraft = {
        ...target,
        aspectRatio: edited.aspectRatio,
        filterId: edited.filterId,
        overlays: edited.overlays,
        width: edited.width,
        height: edited.height,
        editedBlob: edited.mediaType === 'image' ? edited.blob : undefined,
        editedPreviewUrl: edited.mediaType === 'image' ? edited.previewUrl : target.sourcePreviewUrl,
      };
      picker.updateItem(nextItem);
    }

    if (edited.location && !location) {
      setLocation(edited.location);
    }

    if (moveToCaption) {
      setStep('CAPTION');
    } else {
      setEditIndex(Math.min(picker.items.length - 1, idx + 1));
    }
  };

  const handleShare = () => {
    if (submittingLock || picker.items.length === 0) return;
    setSubmittingLock(true);
    const payload: FeedComposerSubmitPayload = {
      items: picker.items,
      caption: caption.trim(),
      location,
    };
    // Transfere posse dos blobs/URLs para o hook de upload em segundo plano e fecha imediatamente
    onSubmitBackground(payload);
    onClose();
  };

  return (
    <>
      {step === 'PICK' && (
        <MediaPicker
          items={picker.items}
          loading={picker.loading}
          error={picker.error}
          isLimitedAccess={picker.permStatus === 'limited'}
          onAddFiles={(files) => void picker.addFiles(files)}
          onOpenCamera={() =>
            void picker.ensurePermissionAndRun('camera', () => void picker.captureNativePhoto())
          }
          onRemoveItem={picker.removeItem}
          onManageLimited={picker.openSettings}
          onNext={() => {
            setEditIndex(0);
            setStep('EDIT');
          }}
          onClose={handleRequestClose}
        />
      )}

      {step === 'EDIT' && (
        <PostEditor
          items={picker.items}
          activeIndex={editIndex}
          initialLocation={location}
          onSelectItem={setEditIndex}
          onCancel={() => setStep('PICK')}
          onSaveItemAndContinue={handleSaveEditedSlide}
        />
      )}

      {step === 'CAPTION' && (
        <div className="fixed inset-0 z-[1340] bg-[#0F0A05] flex flex-col">
          <header
            className="px-4 pb-3 border-b border-white/10 flex items-center justify-between bg-[#0F0A05]"
            style={{ paddingTop: 'max(0.85rem, env(safe-area-inset-top, 0px))' }}
          >
            <button
              type="button"
              aria-label="Voltar para edição"
              onClick={() => setStep('EDIT')}
              className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 text-white flex items-center justify-center"
            >
              <span className="material-icons">arrow_back</span>
            </button>
            <h2 className="text-sm font-black uppercase tracking-widest text-white">
              Nova publicação
            </h2>
            <button
              type="button"
              onClick={handleRequestClose}
              className="min-h-[44px] px-3 text-xs font-bold text-white/60 uppercase"
            >
              Descartar
            </button>
          </header>

          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            <MediaCarouselPreview
              items={picker.items}
              onEditItem={(idx) => {
                setEditIndex(idx);
                setStep('EDIT');
              }}
            />

            <CaptionInput value={caption} onChange={setCaption} />

            <LocationPicker value={location} onChange={setLocation} />
          </div>

          <footer
            className="px-5 pt-3 border-t border-white/10 bg-[#0F0A05]"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 0px))' }}
          >
            <button
              type="button"
              disabled={submittingLock || picker.items.length === 0}
              onClick={handleShare}
              className="w-full min-h-[50px] rounded-2xl bg-[#ECA413] text-black font-black text-xs uppercase tracking-[0.18em] shadow-xl active:scale-[0.99] transition-transform disabled:opacity-40"
            >
              Compartilhar
            </button>
          </footer>
        </div>
      )}

      <PermissionExplainerModal
        isOpen={picker.explainerOpen}
        kind={picker.permKind}
        status={picker.permStatus}
        requesting={picker.requestingPerm}
        title={
          picker.permKind === 'camera'
            ? 'Usar a câmera'
            : 'Acessar suas fotos e vídeos'
        }
        description={
          picker.permKind === 'camera'
            ? 'Para tirar foto ou gravar vídeo para sua publicação no Feed, permita acesso à câmera.'
            : 'Para selecionar fotos e vídeos da sua galeria e montar sua publicação, precisamos da sua permissão.'
        }
        onAllow={() => void picker.confirmPermissionAllow()}
        onOpenSettings={picker.openSettings}
        onClose={() => {
          picker.dismissPermission();
          if (picker.items.length === 0 && picker.permKind === 'photos') {
            onClose();
          }
        }}
      />

      {confirmDiscardOpen && (
        <div className="fixed inset-0 z-[1550] bg-black/80 backdrop-blur-sm flex items-center justify-center p-6">
          <div className="w-full max-w-xs rounded-[28px] bg-[#161009] border border-white/15 p-6 space-y-4 text-center">
            <h4 className="text-sm font-black uppercase text-white">
              Descartar publicação?
            </h4>
            <p className="text-xs text-white/60">
              As alterações feitas nas mídias e na legenda serão perdidas.
            </p>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  picker.clearAll();
                  setConfirmDiscardOpen(false);
                  onClose();
                }}
                className="w-full min-h-[46px] rounded-2xl bg-red-600 text-white font-black text-xs uppercase tracking-widest"
              >
                Descartar
              </button>
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(false)}
                className="w-full min-h-[46px] rounded-2xl bg-white/10 text-white font-bold text-xs uppercase tracking-widest"
              >
                Continuar editando
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
