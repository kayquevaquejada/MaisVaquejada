import React, { useState, useRef, useEffect } from 'react';
import { PermissionPromptModal } from '../../../shared/permissions';
import { validateUploadBlob } from '../../../shared/media';
import { EditorResult, MediaEditorScreen } from '../../media-editor';
import { useStoryCamera } from '../hooks/useStoryCamera';
import { usePublishStory } from '../hooks/usePublishStory';
import { CapturedStoryMedia, StoryMediaItem } from '../types/Story';
import { CameraTopControls } from '../components/CameraControls';
import { ShutterButton } from '../components/ShutterButton';
import { StoryPreviewScreen } from './StoryPreviewScreen';

interface StoryCameraScreenProps {
  isOpen: boolean;
  user: any;
  onClose: () => void;
  onPublished: (created: StoryMediaItem) => void;
}

export const StoryCameraScreen: React.FC<StoryCameraScreenProps> = ({
  isOpen,
  user,
  onClose,
  onPublished,
}) => {
  const [captured, setCaptured] = useState<CapturedStoryMedia | null>(null);
  const [editedResult, setEditedResult] = useState<EditorResult | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [flashEffect, setFlashEffect] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastTapRef = useRef<number>(0);

  const camera = useStoryCamera(isOpen && !captured);
  const { publishing, progress, error, publishStory, cancelPublish, clearError } = usePublishStory();

  useEffect(() => {
    if (!isOpen) {
      if (captured?.previewUrl) URL.revokeObjectURL(captured.previewUrl);
      if (editedResult?.finalImageUri) URL.revokeObjectURL(editedResult.finalImageUri);
      setCaptured(null);
      setEditedResult(null);
      clearError();
    }
  }, [isOpen, captured, editedResult, clearError]);

  if (!isOpen) return null;

  const setNewCaptured = (next: CapturedStoryMedia | null) => {
    if (captured?.previewUrl) {
      URL.revokeObjectURL(captured.previewUrl);
    }
    if (editedResult?.finalImageUri) {
      URL.revokeObjectURL(editedResult.finalImageUri);
    }
    setEditedResult(null);
    clearError();
    setCaptured(next);
  };

  const handleCloseAll = () => {
    if (publishing) {
      cancelPublish();
    }
    camera.stopWebStream();
    if (captured?.previewUrl) {
      URL.revokeObjectURL(captured.previewUrl);
    }
    if (editedResult?.finalImageUri) {
      URL.revokeObjectURL(editedResult.finalImageUri);
    }
    setCaptured(null);
    setEditedResult(null);
    clearError();
    onClose();
  };

  const handleShutterPress = async () => {
    if (isCapturing) return;
    setIsCapturing(true);
    try {
      if (camera.isNative) {
        const result = await camera.captureNativeCamera();
        if (result) setNewCaptured(result);
      } else {
        setFlashEffect(true);
        setTimeout(() => setFlashEffect(false), 120);
        const result = await camera.captureWebPhoto();
        if (result) setNewCaptured(result);
      }
    } catch (err: any) {
      console.error('[StoryCameraScreen] Falha ao capturar foto:', err);
      camera.setCameraError(err?.message || 'Erro ao capturar foto.');
    } finally {
      setIsCapturing(false);
    }
  };

  const handleOpenGallery = async () => {
    if (camera.isNative) {
      const result = await camera.pickNativeGallery();
      if (result) setNewCaptured(result);
    } else {
      fileInputRef.current?.click();
    }
  };

  const handleWebGalleryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      validateUploadBlob(file);
      const isVideo = file.type.startsWith('video/');
      const previewUrl = URL.createObjectURL(file);
      camera.stopWebStream();
      setNewCaptured({
        blob: file,
        previewUrl,
        type: isVideo ? 'video' : 'image',
      });
    } catch (err: any) {
      camera.setCameraError(err?.message || 'Arquivo inválido selecionado.');
    }
  };

  const handleDoubleTapPreview = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      camera.toggleFacingMode();
    }
    lastTapRef.current = now;
  };

  const publishEditedOrCaptured = async (targetMedia: CapturedStoryMedia) => {
    const created = await publishStory(user, targetMedia);
    if (created) {
      if (captured?.previewUrl) {
        URL.revokeObjectURL(captured.previewUrl);
      }
      if (editedResult?.finalImageUri && editedResult.finalImageUri !== targetMedia.previewUrl) {
        URL.revokeObjectURL(editedResult.finalImageUri);
      }
      if (targetMedia.previewUrl) {
        URL.revokeObjectURL(targetMedia.previewUrl);
      }
      setCaptured(null);
      setEditedResult(null);
      onPublished(created);
    }
  };

  const handleEditorComplete = async (result: EditorResult) => {
    if (editedResult?.finalImageUri) {
      URL.revokeObjectURL(editedResult.finalImageUri);
    }
    setEditedResult(result);
    const mediaToPublish: CapturedStoryMedia = {
      blob: result.finalBlob,
      previewUrl: result.finalImageUri,
      type: 'image',
      width: result.width,
      height: result.height,
    };
    await publishEditedOrCaptured(mediaToPublish);
  };

  if (editedResult) {
    return (
      <StoryPreviewScreen
        media={{
          blob: editedResult.finalBlob,
          previewUrl: editedResult.finalImageUri,
          type: 'image',
          width: editedResult.width,
          height: editedResult.height,
        }}
        publishing={publishing}
        progress={progress}
        error={error}
        onRetake={() => {
          URL.revokeObjectURL(editedResult.finalImageUri);
          setEditedResult(null);
          clearError();
        }}
        onPublish={() =>
          publishEditedOrCaptured({
            blob: editedResult.finalBlob,
            previewUrl: editedResult.finalImageUri,
            type: 'image',
            width: editedResult.width,
            height: editedResult.height,
          })
        }
        onCancelUpload={cancelPublish}
        onDismissError={clearError}
      />
    );
  }

  if (captured) {
    if (captured.type === 'image') {
      return (
        <MediaEditorScreen
          isOpen={true}
          imageUri={captured.previewUrl}
          sourceBlob={captured.blob}
          mode="story"
          onBack={() => setNewCaptured(null)}
          onComplete={handleEditorComplete}
        />
      );
    }
    return (
      <StoryPreviewScreen
        media={captured}
        publishing={publishing}
        progress={progress}
        error={error}
        onRetake={() => setNewCaptured(null)}
        onPublish={() => publishEditedOrCaptured(captured)}
        onCancelUpload={cancelPublish}
        onDismissError={clearError}
      />
    );
  }

  return (
    <div className="fixed inset-0 h-[100dvh] z-[1150] bg-black flex flex-col overflow-hidden">
      {flashEffect && <div className="absolute inset-0 bg-white/80 z-40 pointer-events-none" />}

      <CameraTopControls
        flashMode={camera.flashMode}
        onClose={handleCloseAll}
        onCycleFlash={camera.cycleFlashMode}
      />

      {/* Preview 9:16 */}
      <div
        onClick={handleDoubleTapPreview}
        className="flex-1 relative flex items-center justify-center bg-black overflow-hidden"
      >
        {camera.isNative ? (
          <div className="w-full max-w-sm px-8 text-center flex flex-col items-center">
            <div className="w-24 h-24 rounded-full bg-[#ECA413]/15 border border-[#ECA413]/30 flex items-center justify-center mb-6">
              <span className="material-icons text-5xl text-[#ECA413]">photo_camera</span>
            </div>
            <h2 className="text-white text-xl font-black uppercase tracking-tight mb-2">
              Publicar Story (24h)
            </h2>
            <p className="text-white/60 text-xs leading-relaxed mb-6">
              {camera.cameraError ||
                'Toque no botão abaixo para abrir a câmera ou selecione uma foto da galeria.'}
            </p>
          </div>
        ) : camera.cameraError ? (
          <div className="w-full max-w-sm px-8 text-center flex flex-col items-center">
            <div className="w-20 h-20 rounded-full bg-white/5 border border-white/10 flex items-center justify-center mb-5">
              <span className="material-icons text-4xl text-white/40">videocam_off</span>
            </div>
            <p className="text-white/75 text-xs font-bold leading-relaxed mb-6">
              {camera.cameraError}
            </p>
            <button
              type="button"
              onClick={handleOpenGallery}
              className="min-h-[44px] px-6 rounded-full bg-[#ECA413] text-black font-black text-xs uppercase tracking-widest active:scale-95 transition-transform"
            >
              Escolher da galeria
            </button>
          </div>
        ) : (
          <video
            ref={camera.videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover"
            style={{
              transform: camera.facingMode === 'user' ? 'scaleX(-1)' : 'none',
            }}
          />
        )}
      </div>

      {/* Controles inferiores */}
      <div className="absolute bottom-0 left-0 right-0 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-12 px-8 bg-gradient-to-t from-black via-black/65 to-transparent z-30">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <button
            type="button"
            onClick={handleOpenGallery}
            aria-label="Escolher foto da galeria"
            className="w-12 h-12 min-w-[44px] min-h-[44px] rounded-2xl bg-white/10 border border-white/25 flex items-center justify-center text-white active:scale-90 transition-transform"
          >
            <span className="material-icons">photo_library</span>
          </button>

          <ShutterButton
            onPress={handleShutterPress}
            disabled={isCapturing || (!camera.isNative && Boolean(camera.cameraError))}
          />

          <button
            type="button"
            onClick={camera.toggleFacingMode}
            aria-label="Alternar câmera frontal e traseira"
            className="w-12 h-12 min-w-[44px] min-h-[44px] rounded-full bg-white/10 border border-white/25 flex items-center justify-center text-white active:scale-90 transition-transform"
          >
            <span className="material-icons">flip_camera_ios</span>
          </button>
        </div>

        <p className="text-center text-[10px] font-bold uppercase tracking-widest text-white/45 mt-4">
          {camera.isNative
            ? 'Toque no botão laranja para fotografar'
            : 'Toque duplo na tela alterna câmera'}
        </p>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleWebGalleryChange}
        className="hidden"
      />

      <PermissionPromptModal
        isOpen={Boolean(camera.permissionModal)}
        kind={camera.permissionModal?.kind || 'camera'}
        status={camera.permissionModal?.status || 'undecided'}
        description={
          camera.permissionModal?.kind === 'camera' &&
          camera.permissionModal?.status === 'undecided'
            ? 'Precisamos da câmera para você publicar seus Stories'
            : undefined
        }
        onAllow={async () => {
          const action = await camera.handlePermissionAllow();
          if (action === 'camera' && camera.isNative) {
            const result = await camera.captureNativeCamera();
            if (result) setNewCaptured(result);
          } else if (action === 'gallery' && camera.isNative) {
            const result = await camera.pickNativeGallery();
            if (result) setNewCaptured(result);
          }
        }}
        onDismiss={() => {
          const hadCameraModal = camera.permissionModal?.kind === 'camera';
          camera.setPermissionModal(null);
          if (hadCameraModal && !camera.isNative && !camera.cameraReady) {
            camera.setCameraError('Permissão de câmera não concedida. Escolha uma foto da galeria.');
          }
        }}
        onFallbackGallery={() => {
          camera.setPermissionModal(null);
          handleOpenGallery();
        }}
      />
    </div>
  );
};
