"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import { MAX_MOMENT_CARDS } from "@/types/capture";
import type { CreateMode, CreateStep } from "@/types/create";
import type { PhotoAsset } from "@/types/photo";

interface CapturedClip {
  photo: PhotoAsset;
  videoUri: string | null;
}

interface CreateQuestContextValue {
  step: CreateStep;
  mode: CreateMode;
  questName: string;
  endingQuestId: string | null;
  recordedPhoto: PhotoAsset | null;
  recordedVideoUri: string | null;
  momentPhotos: PhotoAsset[];
  startClip: CapturedClip | null;
  openSheet: () => void;
  close: () => void;
  closeCapture: () => void;
  setQuestName: (name: string) => void;
  goToCamera: () => void;
  startEndFlow: (questId: string, questName: string) => void;
  startMomentFlow: (questId: string, questName: string) => void;
  completePhoto: (photo: PhotoAsset, videoUri?: string | null) => void;
  restoreStartClip: (clip: CapturedClip) => void;
  restoreMomentPhotos: (photos: PhotoAsset[]) => void;
  setMomentPhotos: (photos: PhotoAsset[]) => void;
  backToCamera: () => void;
  finishStart: () => void;
  reset: () => void;
}

const CreateQuestContext = createContext<CreateQuestContextValue | null>(null);

export function CreateQuestProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [step, setStep] = useState<CreateStep>("closed");
  const [mode, setMode] = useState<CreateMode>("start");
  const [questName, setQuestNameState] = useState("");
  const [endingQuestId, setEndingQuestId] = useState<string | null>(null);
  const [recordedPhoto, setRecordedPhoto] = useState<PhotoAsset | null>(null);
  const [recordedVideoUri, setRecordedVideoUri] = useState<string | null>(null);
  const [momentPhotos, setMomentPhotosState] = useState<PhotoAsset[]>([]);
  const [startClip, setStartClip] = useState<CapturedClip | null>(null);

  const reset = useCallback(() => {
    setStep("closed");
    setMode("start");
    setQuestNameState("");
    setEndingQuestId(null);
    setRecordedPhoto(null);
    setRecordedVideoUri(null);
    setMomentPhotosState([]);
    setStartClip(null);
  }, []);

  const openSheet = useCallback(() => {
    setMode("start");
    setEndingQuestId(null);
    setQuestNameState("");
    setRecordedPhoto(null);
    setRecordedVideoUri(null);
    setMomentPhotosState([]);
    setStartClip(null);
    setStep("sheet");
  }, []);

  const close = useCallback(() => reset(), [reset]);

  const closeCapture = useCallback(() => {
    if (mode === "start") {
      reset();
      return;
    }
    setStep("closed");
    setRecordedPhoto(null);
    setRecordedVideoUri(null);
  }, [mode, reset]);

  const setQuestName = useCallback((name: string) => {
    setQuestNameState(name);
  }, []);

  const goToCamera = useCallback(() => {
    setStep("camera");
  }, []);

  const startEndFlow = useCallback((questId: string, name: string) => {
    setMode("end");
    setEndingQuestId(questId);
    setQuestNameState(name);
    setRecordedPhoto(null);
    setRecordedVideoUri(null);
    setStep("camera");
  }, []);

  const startMomentFlow = useCallback(
    (questId: string, name: string) => {
      if (momentPhotos.length >= MAX_MOMENT_CARDS) return;
      setMode("moment");
      setEndingQuestId(questId);
      setQuestNameState(name);
      setRecordedPhoto(null);
      setRecordedVideoUri(null);
      setStep("camera");
    },
    [momentPhotos.length],
  );

  const completePhoto = useCallback((photo: PhotoAsset, videoUri: string | null = null) => {
    setRecordedPhoto(photo);
    setRecordedVideoUri(videoUri);
    if (photo.kind === "start") {
      setStartClip({ photo, videoUri });
    }
    setStep("review");
  }, []);

  const restoreStartClip = useCallback((clip: CapturedClip) => {
    setStartClip(clip);
  }, []);

  const restoreMomentPhotos = useCallback((photos: PhotoAsset[]) => {
    setMomentPhotosState((current) => (current.length > 0 ? current : photos.slice(0, MAX_MOMENT_CARDS)));
  }, []);

  const setMomentPhotos = useCallback((photos: PhotoAsset[]) => {
    setMomentPhotosState(photos.slice(0, MAX_MOMENT_CARDS));
  }, []);

  const backToCamera = useCallback(() => {
    setRecordedPhoto(null);
    setRecordedVideoUri(null);
    setStep("camera");
  }, []);

  const finishStart = useCallback(() => {
    setStep("closed");
    setRecordedPhoto(null);
    setRecordedVideoUri(null);
  }, []);

  const value = useMemo<CreateQuestContextValue>(
    () => ({
      step,
      mode,
      questName,
      endingQuestId,
      recordedPhoto,
      recordedVideoUri,
      momentPhotos,
      startClip,
      openSheet,
      close,
      closeCapture,
      setQuestName,
      goToCamera,
      startEndFlow,
      startMomentFlow,
      completePhoto,
      restoreStartClip,
      restoreMomentPhotos,
      setMomentPhotos,
      backToCamera,
      finishStart,
      reset,
    }),
    [
      step,
      mode,
      questName,
      endingQuestId,
      recordedPhoto,
      recordedVideoUri,
      momentPhotos,
      startClip,
      openSheet,
      close,
      closeCapture,
      setQuestName,
      goToCamera,
      startEndFlow,
      startMomentFlow,
      completePhoto,
      restoreStartClip,
      restoreMomentPhotos,
      setMomentPhotos,
      backToCamera,
      finishStart,
      reset,
    ],
  );

  return (
    <CreateQuestContext.Provider value={value}>
      {children}
    </CreateQuestContext.Provider>
  );
}

export function useCreateQuest(): CreateQuestContextValue {
  const context = useContext(CreateQuestContext);

  if (!context) {
    throw new Error("useCreateQuest must be used within a CreateQuestProvider.");
  }

  return context;
}
