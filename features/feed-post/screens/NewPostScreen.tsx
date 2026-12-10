import React, { useState, useRef, useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  Camera,
  CameraDirection,
  CameraResultType,
  CameraSource,
  MediaTypeSelection,
} from '@capacitor/camera';
import {
  checkMediaPermission,
  MediaPermissionKind,
  MediaPermissionStatus,
  PermissionPromptModal,
  requestMediaPermission,
} from '../../../shared/permissions';
import { readMediaUriAsBlob, validateUploadBlob } from '../../../shared/media';
import { EditorResult, MediaEditorScreen } from '../../media-editor';
import { usePublishPost } from '../hooks/usePublishPost';
import { PostCropRatio, PublishedFeedPost, SelectedPostMedia } from '../types/Post';
import { MediaSourcePicker } from '../components/MediaSourcePicker';
import { PostPreviewScreen } from './PostPreviewScreen';

interface NewPostScreenProps {
  isOpen: boolean;
  user: any;
  onClose: () => void;
  onPublished: (post: PublishedFeedPost) => void;
}

export const NewPostScreen: React.FC<NewPostScreenProps> = ({
  isOpen,
  user,
  onClose,
  onPublished,
}) => {
  const isNative = Capacitor.isNativePlatform();
  const [selectedMedia, setSelectedMedia] = useState<SelectedPostMedia | null>(null);
  const [editedResult, setEditedResult] = useState<EditorResult | null>(null);
  const [cropRatio, setCropRatio] = useState<PostCropRatio>('4:5');
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [pickerError, setPickerError] = useState<string | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  // Web live camera fallback
  const [webCameraOpen, setWebCameraOpen] = useState(false);
  const webVideoRef = useRef<HTMLVideoElement | null>(null);
  const webStreamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [permissionModal, setPermissionModal] = useState<{
    kind: MediaPermissionKind;
    status: MediaPermissionStatus;
    action: 'gallery' | 'camera';
  } | null>(null);

  const { publishing, progress, error, publishPost, cancelPublish, clearError } = usePublishPost();

  const stopWebCamera = () => {
    if (webStreamRef.current) {
      webStreamRef.current.getTracks().forEach((t) => t.stop());
      webStreamRef.current = null;
    }
    if (webVideoRef.current) {
      webVideoRef.current.srcObject = null;
    }
    setWebCameraOpen(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopWebCamera();
      if (selectedMedia?.previewUrl) {
        URL.revokeObjectURL(selectedMedia.previewUrl);
      }
      if (editedResult?.finalImageUri) {
        URL.revokeObjectURL(editedResult.finalImageUri);
      }
      setSelectedMedia(null);
      setEditedResult(null);
      setCaption('');
      setLocation('');
      setPickerError(null);
      setConfirmDiscardOpen(false);
      clearError();
    }
    return () => stopWebCamera();
  }, [isOpen]);

  if (!isOpen) return null;

  const hasUnsavedContent = Boolean(selectedMedia || caption.trim().length > 0 || location.trim().length > 0);

  const setMediaClean = (next: SelectedPostMedia | null) => {
    if (selectedMedia?.previewUrl) {
      URL.revokeObjectURL(selectedMedia.previewUrl);
    }
    if (editedResult?.finalImageUri) {
      URL.revokeObjectURL(editedResult.finalImageUri);
    }
    setEditedResult(null);
    setPickerError(null);
    clearError();
    setSelectedMedia(next);
  };

  const executeClose = () => {
    if (publishing) cancelPublish();
    stopWebCamera();
    if (selectedMedia?.previewUrl) {
      URL.revokeObjectURL(selectedMedia.previewUrl);
    }
    if (editedResult?.finalImageUri) {
      URL.revokeObjectURL(editedResult.finalImageUri);
    }
    setSelectedMedia(null);
    setEditedResult(null);
    setCaption('');
    setLocation('');
    setConfirmDiscardOpen(false);
    onClose();
  };

  const handleRequestClose = () => {
    if (publishing) {
      cancelPublish();
      return;
    }
    if (hasUnsavedContent) {
      setConfirmDiscardOpen(true);
      return;
    }
    executeClose();
  };

  const runGalleryPicker = async () => {
    setPickerError(null);
    if (!isNative) {
      fileInputRef.current?.click();
      return;
    }

    try {
      const gallery = await Camera.chooseFromGallery({
        mediaType: MediaTypeSelection.Photo,
        allowMultipleSelection: false,
        quality: 90,
        correctOrientation: true,
      });

      const first = gallery?.results?.[0];
      const uri = first?.webPath || first?.uri;
      if (!uri) {
        const legacy = await Camera.getPhoto({
          quality: 90,
          resultType: CameraResultType.Uri,
          source: CameraSource.Photos,
        });
        if (!legacy.webPath) return;
        const blob = await readMediaUriAsBlob(legacy.webPath);
        setMediaClean({ blob, previewUrl: URL.createObjectURL(blob), type: 'image' });
        return;
      }

      const blob = await readMediaUriAsBlob(uri);
      setMediaClean({ blob, previewUrl: URL.createObjectURL(blob), type: 'image' });
    } catch (err: any) {
      const msg = String(err?.message || err || '');
      if (msg.toLowerCase().includes('cancel')) return;
      console.error('[NewPostScreen] Erro ao abrir galeria:', err);
      setPickerError('Não foi possível abrir sua galeria. Tente novamente.');
    }
  };

  const startWebCameraCapture = async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setPickerError('Câmera ao vivo indisponível neste navegador. Escolha uma foto da galeria.');
      return;
    }
    try {
      setPickerError(null);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1440 }, height: { ideal: 1440 } },
        audio: false,
      });
      webStreamRef.current = stream;
      setWebCameraOpen(true);
      requestAnimationFrame(() => {
        if (webVideoRef.current) {
          webVideoRef.current.srcObject = stream;
        }
      });
    } catch (err: any) {
      console.error('[NewPostScreen] Erro ao abrir câmera web:', err);
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setPermissionModal({ kind: 'camera', status: 'denied', action: 'camera' });
      } else {
        setPickerError('Câmera indisponível neste dispositivo. Escolha uma foto da galeria.');
      }
    }
  };

  const runCameraCapture = async () => {
    setPickerError(null);
    if (!isNative) {
      await startWebCameraCapture();
      return;
    }

    try {
      const result = await Camera.takePhoto({
        quality: 90,
        correctOrientation: true,
        cameraDirection: CameraDirection.Rear,
        presentationStyle: 'fullscreen',
      });
      const uri = result.webPath || result.uri;
      if (!uri) return;
      const blob = await readMediaUriAsBlob(uri);
      setMediaClean({ blob, previewUrl: URL.createObjectURL(blob), type: 'image' });
    } catch (err: any) {
      const msg = String(err?.message || err || '');
      if (msg.toLowerCase().includes('cancel')) return;
      console.error('[NewPostScreen] Erro na câmera nativa:', err);
      if (msg.includes('OS-PLUG-CAMR-0003') || msg.toLowerCase().includes('permission')) {
        setPermissionModal({ kind: 'camera', status: 'denied', action: 'camera' });
      } else {
        setPickerError(
          'Câmera indisponível neste dispositivo ou simulador. Escolha uma foto da galeria.'
        );
      }
    }
  };

  const handleChooseSource = async (action: 'gallery' | 'camera') => {
    const kind: MediaPermissionKind = action === 'gallery' ? 'photos' : 'camera';
    const status = await checkMediaPermission(kind);
    if (status === 'granted') {
      if (action === 'gallery') await runGalleryPicker();
      else await runCameraCapture();
      return;
    }
    setPermissionModal({ kind, status, action });
  };

  const handleWebFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      validateUploadBlob(file);
      const isVideo = file.type.startsWith('video/');
      setMediaClean({
        blob: file,
        previewUrl: URL.createObjectURL(file),
        type: isVideo ? 'video' : 'image',
      });
    } catch (err: any) {
      setPickerError(err?.message || 'Arquivo inválido selecionado.');
    }
  };

  const handleCaptureWebFrame = async () => {
    const video = webVideoRef.current;
    if (!video || video.videoWidth === 0) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Falha ao capturar imagem.'))),
        'image/jpeg',
        0.92
      );
    });
    stopWebCamera();
    setMediaClean({ blob, previewUrl: URL.createObjectURL(blob), type: 'image' });
  };

  const handleEditorComplete = (result: EditorResult) => {
    if (editedResult?.finalImageUri) {
      URL.revokeObjectURL(editedResult.finalImageUri);
    }
    setEditedResult(result);
    if (result.cropAspect === '1:1' || result.cropAspect === '4:5') {
      setCropRatio(result.cropAspect);
    }
    if (result.location?.label) {
      setLocation(result.location.label);
    }
  };

  const handlePublishConfirm = async () => {
    const mediaToPublish: SelectedPostMedia | null = editedResult
      ? {
          blob: editedResult.finalBlob,
          previewUrl: editedResult.finalImageUri,
          type: 'image',
        }
      : selectedMedia;

    if (!mediaToPublish) return;
    const created = await publishPost(user, mediaToPublish, {
      caption,
      location,
      aspectRatio: cropRatio,
    });
    if (created) {
      if (selectedMedia?.previewUrl) {
        URL.revokeObjectURL(selectedMedia.previewUrl);
      }
      if (editedResult?.finalImageUri) {
        URL.revokeObjectURL(editedResult.finalImageUri);
      }
      setSelectedMedia(null);
      setEditedResult(null);
      setCaption('');
      setLocation('');
      onPublished(created);
    }
  };

  if (selectedMedia && selectedMedia.type === 'image' && !editedResult) {
    return (
      <MediaEditorScreen
        isOpen={true}
        imageUri={selectedMedia.previewUrl}
        sourceBlob={selectedMedia.blob}
        mode="feed"
        onBack={() => setMediaClean(null)}
        onComplete={handleEditorComplete}
      />
    );
  }

  return (
    <div className="fixed inset-0 h-[100dvh] z-[1150] bg-[#0F0A05] flex flex-col">
      {/* Cabeçalho */}
      <header className="pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-3 px-4 border-b border-white/10 flex items-center justify-between bg-[#0F0A05]">
        <button
          type="button"
          onClick={handleRequestClose}
          aria-label="Voltar ou fechar nova postagem"
          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-white active:scale-90 transition-transform"
        >
          <span className="material-icons">{selectedMedia ? 'arrow_back' : 'close'}</span>
        </button>

        <div className="text-center">
          <p className="text-[9px] font-black uppercase tracking-[0.2em] text-[#ECA413]">+VAQUEJADA</p>
          <h1 className="text-sm font-black text-white uppercase tracking-tight italic">
            {selectedMedia ? 'Editar e Publicar' : 'Nova Postagem'}
          </h1>
        </div>

        <div className="w-11" />
      </header>

      {webCameraOpen ? (
        <div className="flex-1 flex flex-col bg-black relative">
          <video ref={webVideoRef} autoPlay playsInline muted className="flex-1 w-full object-cover" />
          <div className="p-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] flex items-center justify-center gap-6 bg-black/90">
            <button
              type="button"
              onClick={stopWebCamera}
              className="min-h-[44px] px-5 rounded-full bg-white/10 text-white text-xs font-black uppercase tracking-widest"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleCaptureWebFrame}
              aria-label="Capturar foto"
              className="w-20 h-20 rounded-full border-4 border-white/40 p-1.5 flex items-center justify-center active:scale-90 transition-transform"
            >
              <span className="w-full h-full rounded-full bg-[#ECA413]" />
            </button>
          </div>
        </div>
      ) : selectedMedia ? (
        <PostPreviewScreen
          media={
            editedResult
              ? {
                  blob: editedResult.finalBlob,
                  previewUrl: editedResult.finalImageUri,
                  type: 'image',
                }
              : selectedMedia
          }
          cropRatio={cropRatio}
          caption={caption}
          location={location}
          publishing={publishing}
          progress={progress}
          error={error}
          onChangeRatio={setCropRatio}
          onChangeCaption={setCaption}
          onChangeLocation={setLocation}
          onBack={() => {
            if (editedResult) {
              URL.revokeObjectURL(editedResult.finalImageUri);
              setEditedResult(null);
              return;
            }
            setMediaClean(null);
          }}
          onPublish={handlePublishConfirm}
          onCancelUpload={cancelPublish}
          onDismissError={clearError}
        />
      ) : (
        <MediaSourcePicker
          onPickGallery={() => handleChooseSource('gallery')}
          onTakePhoto={() => handleChooseSource('camera')}
          errorMessage={pickerError}
        />
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleWebFileChange}
        className="hidden"
      />

      <PermissionPromptModal
        isOpen={Boolean(permissionModal)}
        kind={permissionModal?.kind || 'camera'}
        status={permissionModal?.status || 'undecided'}
        onAllow={async () => {
          if (!permissionModal) return;
          const next = await requestMediaPermission(permissionModal.kind);
          if (next === 'granted') {
            const action = permissionModal.action;
            setPermissionModal(null);
            if (action === 'gallery') await runGalleryPicker();
            else await runCameraCapture();
          } else {
            setPermissionModal({ ...permissionModal, status: next });
          }
        }}
        onDismiss={() => setPermissionModal(null)}
        onFallbackGallery={
          permissionModal?.action === 'camera'
            ? () => {
                setPermissionModal(null);
                handleChooseSource('gallery');
              }
            : undefined
        }
      />

      {/* Confirmação ao descartar publicação com conteúdo */}
      {confirmDiscardOpen && (
        <div
          className="fixed inset-0 z-[1250] bg-black/80 backdrop-blur-sm flex items-center justify-center p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Descartar publicação?"
        >
          <div className="w-full max-w-xs rounded-[28px] bg-[#161009] border border-white/10 p-6 text-center shadow-2xl">
            <h3 className="text-base font-black text-white uppercase tracking-tight mb-2">
              Descartar publicação?
            </h3>
            <p className="text-xs text-white/60 leading-relaxed mb-6">
              Se você voltar agora, a foto e a legenda preenchidas serão perdidas.
            </p>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={executeClose}
                className="w-full min-h-[44px] rounded-2xl bg-red-500 text-white font-black text-xs uppercase tracking-widest active:scale-95 transition-transform"
              >
                Descartar
              </button>
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(false)}
                className="w-full min-h-[44px] rounded-2xl bg-white/10 text-white font-black text-xs uppercase tracking-widest active:scale-95 transition-transform"
              >
                Continuar editando
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
