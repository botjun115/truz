"use client";

import { createContext, useCallback, useContext } from "react";
import { useAuth } from "@/context/AuthContext";

interface RegisterGateValue {
  openRegister: () => void;
  requireRegister: () => boolean;
}

const RegisterGateContext = createContext<RegisterGateValue | null>(null);

export function RegisterGateProvider({
  openRegister,
  children,
}: {
  openRegister: () => void;
  children: React.ReactNode;
}) {
  const { accountEmail } = useAuth();
  const requireRegister = useCallback(() => {
    if (accountEmail) return true;
    openRegister();
    return false;
  }, [accountEmail, openRegister]);

  return (
    <RegisterGateContext.Provider value={{ openRegister, requireRegister }}>
      {children}
    </RegisterGateContext.Provider>
  );
}

export function useRegisterGate(): RegisterGateValue {
  const value = useContext(RegisterGateContext);
  if (!value) {
    throw new Error("useRegisterGate must be used within a RegisterGateProvider.");
  }
  return value;
}
