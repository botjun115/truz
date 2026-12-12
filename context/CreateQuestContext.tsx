"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import type { CreateMode, CreateStep } from "@/types/create";
import type { PhotoAsset } from "@/types/photo";

interface CreateQuestContextValue {
  step: CreateStep;
  mode: CreateMode;
  questName: string;
  endingQuestId: string | null;
  recordedPhoto: PhotoAsset | null;
  openSheet: () => void;
  close: () => void;
  setQuestName: (name: string) => void;
  goToCamera: () => void;
  startEndFlow: (questId: string, questName: string) => void;
  completePhoto: (photo: PhotoAsset) => void;
  backToCamera: () => void;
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

  const reset = useCallback(() => {
    setStep("closed");
    setMode("start");
    setQuestNameState("");
    setEndingQuestId(null);
    setRecordedPhoto(null);
  }, []);

  const openSheet = useCallback(() => {
    setMode("start");
    setEndingQuestId(null);
    setQuestNameState("");
    setRecordedPhoto(null);
    setStep("sheet");
  }, []);

  const close = useCallback(() => reset(), [reset]);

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
    setStep("camera");
  }, []);

  const completePhoto = useCallback((photo: PhotoAsset) => {
    setRecordedPhoto(photo);
    setStep("review");
  }, []);

  const backToCamera = useCallback(() => {
    setRecordedPhoto(null);
    setStep("camera");
  }, []);

  const value = useMemo<CreateQuestContextValue>(
    () => ({
      step,
      mode,
      questName,
      endingQuestId,
      recordedPhoto,
      openSheet,
      close,
      setQuestName,
      goToCamera,
      startEndFlow,
      completePhoto,
      backToCamera,
      reset,
    }),
    [
      step,
      mode,
      questName,
      endingQuestId,
      recordedPhoto,
      openSheet,
      close,
      setQuestName,
      goToCamera,
      startEndFlow,
      completePhoto,
      backToCamera,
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
