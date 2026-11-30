import { createContext } from "react";

export type Measurable = {
  measureInWindow: (callback: (x: number, y: number, width: number, height: number) => void) => void;
};

// The field errors now shown on a Screen, so it can scroll to the first one.
export const ErrorRegistryContext = createContext<Set<Measurable> | null>(null);
