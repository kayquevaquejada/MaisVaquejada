import React, { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  createLogger,
  readImageDimensionsFromUrl,
  triggerHaptic,
} from '../../../shared/media';
import { STORY_CAMERA_BITRATE_BPS, STORY_MAX_SECONDS } from '../constants';
import { StoryDraftMedia, StoryMediaItem } from '../types/story.types';
import { validateStoryMediaFile } from '../utils/validateStoryMedia';
import { StoryEditor } from './StoryEditor';

const logger = createLogger('StoryCamera');

interface StoryCameraProps {
  isOpen: boolean;
  micMissingForVideo: boolean;
  onClose: () => void;
  onPublished: (created: StoryMediaItem) => void;
}

type FlashMode = 'off' | 'on' | 'auto';

const PREFERRED_VIDEO_MIMES = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1',
  'video/mp4',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

function selectBestRecorderMime(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  return PREFERRED_VIDEO_MIMES.find((mime) => MediaRecorder.isTypeSupported(mime));
}

function formatClock(sec: number): string {
  const s = Math.min(STORY_MAX_SECONDS, Math.max(0, Math.floor(sec)));
  return `00:${String(s).padStart(2, '0')}`;
}

export const StoryCamera: React.FC<StoryCameraProps> = ({
  isOpen,
  micMissingForVideo,
  onClose,
  onPublished,
}) => {
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [flashMode, setFlashMode] = useState<FlashMode>('off');
  const [torchSupported, setTorchSupported] = useState(false);
  const [screenFlashActive, setScreenFlashActive] = useState(false);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [galleryError, setGalleryError] = useState<string | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [draft, setDraft] = useState<StoryDraftMedia | null>(null);

  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const recordStartedAtRef = useRef<number>(0);
  const holdTimerRef = useRef<number | null>(null);
  const recordTickRef = useRef<number | null>(null);
  const pointerDownAtRef = useRef<number>(0);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const stopStream = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (recordTickRef.current !== null) {
      window.clearInterval(recordTickRef.current);
      recordTickRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoElRef.current) {
      videoElRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  const applyTorch = useCallback(async (mode: FlashMode, facing: 'environment' | 'user') => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || facing !== 'environment') return;
    try {
      const caps = track.getCapabilities?.() as MediaTrackCapabilities & { torch?: boolean };
      if (!caps?.torch) return;
      const torchConstraint: MediaTrackConstraintSet & { torch?: boolean } = {
        torch: mode === 'on',
      };
      await track.applyConstraints({
        advanced: [torchConstraint],
      });
    } catch (err) {
      logger.warn('Não foi possível alternar lanterna', err);
    }
  }, []);

  const startCamera = useCallback(async () => {
    if (!isOpen || draft) return;
    stopStream();
    setCameraError(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Câmera ao vivo indisponível neste dispositivo. Use a galeria abaixo.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1080 },
          height: { ideal: 1920 },
        },
        audio: !micMissingForVideo,
      });

      streamRef.current = stream;
      if (videoElRef.current) {
        videoElRef.current.srcObject = stream;
        await videoElRef.current.play().catch(() => {});
      }

      const vTrack = stream.getVideoTracks()[0];
      const caps = vTrack?.getCapabilities?.() as
        | (MediaTrackCapabilities & { torch?: boolean })
        | undefined;
      setTorchSupported(Boolean(caps?.torch));
      setCameraReady(true);

      if (facingMode === 'environment' && caps?.torch && flashMode === 'on') {
        void applyTorch('on', facingMode);
      }
    } catch (err) {
      logger.error('Erro ao inicializar câmera de Story', err);
      const isBusy =
        err instanceof DOMException &&
        (err.name === 'NotReadableError' || err.name === 'AbortError');
      setCameraError(
        isBusy
          ? 'A câmera está sendo usada por outro aplicativo. Feche o outro app ou escolha da galeria.'
          : 'Não foi possível abrir a câmera agora. Você pode escolher uma mídia da galeria.'
      );
    }
  }, [isOpen, draft, facingMode, micMissingForVideo, stopStream, applyTorch, flashMode]);

  useEffect(() => {
    if (isOpen && !draft) {
      void startCamera();
    } else {
      stopStream();
    }
    return () => stopStream();
  }, [isOpen, draft, facingMode, startCamera, stopStream]);

  const stopRecordingSafely = useCallback(() => {
    if (recordTickRef.current !== null) {
      window.clearInterval(recordTickRef.current);
      recordTickRef.current = null;
    }
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
    setIsRecording(false);
    triggerHaptic('recordStop');
  }, []);

  // Protege contra ligação, troca de app ou botão voltar durante gravação/câmera aberta
  useEffect(() => {
    if (!isOpen) return;

    const handleHidden = () => {
      if (recorderRef.current && recorderRef.current.state === 'recording') {
        stopRecordingSafely();
      } else if (!draft) {
        stopStream();
      }
    };

    const onVisChange = () => {
      if (document.hidden) handleHidden();
      else if (!draft) void startCamera();
    };
    document.addEventListener('visibilitychange', onVisChange);

    let capAppListener: { remove: () => Promise<void> } | null = null;
    let backListener: { remove: () => Promise<void> } | null = null;

    if (Capacitor.isNativePlatform()) {
      void CapApp.addListener('appStateChange', ({ isActive }) => {
        if (!isActive) handleHidden();
        else if (!draft) void startCamera();
      }).then((h) => {
        capAppListener = h;
      });

      void CapApp.addListener('backButton', () => {
        if (draft) {
          URL.revokeObjectURL(draft.previewUrl);
          setDraft(null);
        } else {
          stopStream();
          onClose();
        }
      }).then((h) => {
        backListener = h;
      });
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      void capAppListener?.remove();
      void backListener?.remove();
    };
  }, [isOpen, draft, stopRecordingSafely, stopStream, startCamera, onClose]);

  const capturePhoto = async () => {
    const vid = videoElRef.current;
    if (!vid || !cameraReady) return;
    triggerHaptic('shutter');

    if (facingMode === 'user' && flashMode === 'on') {
      setScreenFlashActive(true);
      await new Promise((r) => window.setTimeout(r, 90));
    }

    const w = vid.videoWidth || 1080;
    const h = vid.videoHeight || 1920;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (facingMode === 'user') {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(vid, 0, 0, w, h);

    setScreenFlashActive(false);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
    );
    if (!blob) {
      setGalleryError('Não foi possível capturar a foto.');
      return;
    }

    const previewUrl = URL.createObjectURL(blob);
    setDraft({
      blob,
      previewUrl,
      mediaType: 'image',
      width: w,
      height: h,
      durationSeconds: STORY_MAX_SECONDS,
    });
  };

  const beginVideoRecording = () => {
    const stream = streamRef.current;
    if (!stream || typeof MediaRecorder === 'undefined') {
      setGalleryError('Gravação direta indisponível. Escolha um vídeo da galeria.');
      return;
    }

    try {
      const mimeType = selectBestRecorderMime();
      const options: MediaRecorderOptions = {
        videoBitsPerSecond: STORY_CAMERA_BITRATE_BPS,
      };
      if (mimeType) options.mimeType = mimeType;

      const recorder = new MediaRecorder(stream, options);
      recordedChunksRef.current = [];
      recordStartedAtRef.current = Date.now();
      setRecordingSec(0);
      setIsRecording(true);
      triggerHaptic('recordStart');

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const elapsed = Math.min(
          STORY_MAX_SECONDS,
          Math.max(0.8, (Date.now() - recordStartedAtRef.current) / 1000)
        );
        const outMime = recorder.mimeType || mimeType || 'video/mp4';
        const blob = new Blob(recordedChunksRef.current, { type: outMime });
        if (blob.size <= 0) {
          setGalleryError('Gravação muito curta. Segure por mais tempo.');
          return;
        }
        const vid = videoElRef.current;
        const previewUrl = URL.createObjectURL(blob);
        setDraft({
          blob,
          previewUrl,
          mediaType: 'video',
          width: vid?.videoWidth || 720,
          height: vid?.videoHeight || 1280,
          durationSeconds: Number(elapsed.toFixed(2)),
        });
      };

      recorderRef.current = recorder;
      recorder.start(250);

      recordTickRef.current = window.setInterval(() => {
        const sec = (Date.now() - recordStartedAtRef.current) / 1000;
        setRecordingSec(sec);
        if (sec >= STORY_MAX_SECONDS) {
          stopRecordingSafely();
        }
      }, 100);
    } catch (err) {
      logger.error('Erro ao iniciar gravação do status', err);
      setIsRecording(false);
      setGalleryError('Não foi possível iniciar a gravação neste aparelho.');
    }
  };

  const handleShutterDown = () => {
    if (!cameraReady || isRecording) return;
    setGalleryError(null);
    pointerDownAtRef.current = Date.now();
    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      beginVideoRecording();
    }, 260);
  };

  const handleShutterUp = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
      if (Date.now() - pointerDownAtRef.current < 260 && !isRecording) {
        void capturePhoto();
      }
      return;
    }
    if (isRecording) {
      stopRecordingSafely();
    }
  };

  const handleGalleryFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setGalleryError(null);

    try {
      const valid = await validateStoryMediaFile(file, file.name);
      const previewUrl = URL.createObjectURL(file);
      if (valid.kind === 'image') {
        const dims = await readImageDimensionsFromUrl(previewUrl);
        setDraft({
          blob: file,
          previewUrl,
          mediaType: 'image',
          width: dims.width,
          height: dims.height,
          durationSeconds: STORY_MAX_SECONDS,
        });
      } else {
        setDraft({
          blob: file,
          previewUrl,
          mediaType: 'video',
          width: valid.width,
          height: valid.height,
          durationSeconds: valid.durationSeconds,
        });
      }
    } catch (err) {
      setGalleryError(
        err instanceof Error ? err.message : 'Arquivo selecionado inválido para status.'
      );
    }
  };

  if (!isOpen) return null;

  if (draft) {
    return (
      <StoryEditor
        draft={draft}
        onDiscard={() => {
          URL.revokeObjectURL(draft.previewUrl);
          setDraft(null);
        }}
        onPublished={(created) => {
          URL.revokeObjectURL(draft.previewUrl);
          setDraft(null);
          onPublished(created);
        }}
      />
    );
  }

  const canShowFlash = facingMode === 'user' || torchSupported;
  const recordRingProgress = Math.min(1, recordingSec / STORY_MAX_SECONDS);
  const ringCircumference = 2 * Math.PI * 36;

  return (
    <div className="fixed inset-0 z-[1250] bg-black flex flex-col select-none">
      {/* Preview de câmera em tela cheia */}
      <video
        ref={videoElRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 w-full h-full object-cover ${
          facingMode === 'user' ? '-scale-x-100' : ''
        }`}
      />

      {/* Flash branco simulado na câmera frontal */}
      {screenFlashActive && (
        <div className="fixed inset-0 z-[1290] bg-white pointer-events-none" />
      )}

      {/* Barra superior */}
      <header
        className="relative z-20 px-4 flex items-center justify-between"
        style={{ paddingTop: 'max(0.85rem, env(safe-area-inset-top, 0px))' }}
      >
        <button
          type="button"
          aria-label="Fechar câmera"
          onClick={() => {
            stopStream();
            onClose();
          }}
          className="min-w-[44px] min-h-[44px] rounded-full bg-black/55 backdrop-blur-md text-white flex items-center justify-center active:scale-90 transition-transform"
        >
          <span className="material-icons">close</span>
        </button>

        {isRecording ? (
          <div className="px-3.5 py-1.5 rounded-full bg-red-600/90 text-white text-xs font-black tracking-widest flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            <span>
              {formatClock(recordingSec)} / {formatClock(STORY_MAX_SECONDS)}
            </span>
          </div>
        ) : (
          <div className="w-11" />
        )}

        {canShowFlash ? (
          <button
            type="button"
            aria-label={`Flash ${flashMode}`}
            onClick={() => {
              const next: FlashMode =
                flashMode === 'off' ? 'on' : flashMode === 'on' ? 'auto' : 'off';
              setFlashMode(next);
              void applyTorch(next, facingMode);
            }}
            className="min-w-[44px] min-h-[44px] rounded-full bg-black/55 backdrop-blur-md text-white flex items-center justify-center active:scale-90 transition-transform"
          >
            <span className="material-icons text-[#ECA413]">
              {flashMode === 'off'
                ? 'flash_off'
                : flashMode === 'auto'
                  ? 'flash_auto'
                  : 'flash_on'}
            </span>
          </button>
        ) : (
          <div className="w-11" />
        )}
      </header>

      {/* Avisos (microfone negado / erro câmera / erro galeria) */}
      <div className="relative z-20 px-5 pt-3 space-y-2">
        {micMissingForVideo && (
          <div className="rounded-2xl bg-black/70 border border-[#ECA413]/40 px-3.5 py-2 text-[11px] text-white/85 text-center backdrop-blur-md">
            Microfone sem permissão: fotos funcionam normalmente; vídeos serão gravados sem som.
          </div>
        )}
        {(cameraError || galleryError) && (
          <div className="rounded-2xl bg-red-950/90 border border-red-400/40 px-4 py-3 text-xs text-red-100 text-center space-y-2">
            <p>{galleryError || cameraError}</p>
            {cameraError && (
              <button
                type="button"
                onClick={() => void startCamera()}
                className="px-4 py-1.5 rounded-xl bg-[#ECA413] text-black text-[10px] font-black uppercase"
              >
                Tentar câmera novamente
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex-1" />

      {/* Controles inferiores */}
      <footer
        className="relative z-20 px-6 flex items-center justify-between"
        style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom, 0px))' }}
      >
        {/* Galeria */}
        <button
          type="button"
          aria-label="Escolher foto ou vídeo da galeria"
          onClick={() => galleryInputRef.current?.click()}
          className="min-w-[48px] min-h-[48px] rounded-2xl bg-black/60 border border-white/25 text-white flex items-center justify-center backdrop-blur-md active:scale-90 transition-transform"
        >
          <span className="material-icons text-2xl">photo_library</span>
        </button>

        {/* Botão de captura: toque = foto, segurar = vídeo 15s */}
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            disabled={!cameraReady}
            aria-label="Tocar para foto ou segurar para gravar vídeo"
            onPointerDown={handleShutterDown}
            onPointerUp={handleShutterUp}
            onPointerCancel={handleShutterUp}
            className="relative w-20 h-20 rounded-full flex items-center justify-center active:scale-95 transition-transform disabled:opacity-40 touch-none"
          >
            <svg className="absolute inset-0 w-20 h-20 -rotate-90" viewBox="0 0 80 80">
              <circle
                cx="40"
                cy="40"
                r="36"
                fill="none"
                stroke="rgba(255,255,255,0.35)"
                strokeWidth="4"
              />
              {isRecording && (
                <circle
                  cx="40"
                  cy="40"
                  r="36"
                  fill="none"
                  stroke="#ECA413"
                  strokeWidth="5"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringCircumference * (1 - recordRingProgress)}
                  strokeLinecap="round"
                />
              )}
            </svg>
            <span
              className={`rounded-full transition-all ${
                isRecording
                  ? 'w-8 h-8 rounded-lg bg-red-500'
                  : 'w-14 h-14 bg-white border-2 border-black/15'
              }`}
            />
          </button>
          <span className="text-[10px] font-bold uppercase tracking-wider text-white/75 drop-shadow">
            {isRecording ? 'Gravando...' : 'Toque foto • Segure vídeo'}
          </span>
        </div>

        {/* Alternar câmera */}
        <button
          type="button"
          aria-label="Alternar câmera frontal ou traseira"
          onClick={() =>
            setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
          }
          className="min-w-[48px] min-h-[48px] rounded-full bg-black/60 border border-white/25 text-white flex items-center justify-center backdrop-blur-md active:scale-90 transition-transform"
        >
          <span className="material-icons text-2xl">flip_camera_ios</span>
        </button>
      </footer>

      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*,video/mp4,video/quicktime,video/webm"
        onChange={(e) => void handleGalleryFileChange(e)}
        className="hidden"
      />
    </div>
  );
};
