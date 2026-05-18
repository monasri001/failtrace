"use client";

import {
  createContext,
  useContext,
  useState,
  useCallback,
  ReactNode,
} from "react";
import type { AnalyzeResult } from "./failtrace-api";

export type SimulatedEntry = AnalyzeResult & {
  simulated_at: string;        // ISO timestamp added client-side
  endpoint_url: string;        // constructed from endpoint_id
  status_code: number;         // echoed from form payload
  retry_count: number;         // attempt_number - 1
};

type SimulatorContextType = {
  simulatedEvents: SimulatedEntry[];
  addSimulatedEvent: (entry: SimulatedEntry) => void;
  clearSimulated: () => void;
  lastSimulatedAt: string | null;
};

const SimulatorContext = createContext<SimulatorContextType>({
  simulatedEvents: [],
  addSimulatedEvent: () => {},
  clearSimulated: () => {},
  lastSimulatedAt: null,
});

export function SimulatorProvider({ children }: { children: ReactNode }) {
  const [simulatedEvents, setSimulatedEvents] = useState<SimulatedEntry[]>([]);
  const [lastSimulatedAt, setLastSimulatedAt] = useState<string | null>(null);

  const addSimulatedEvent = useCallback((entry: SimulatedEntry) => {
    setSimulatedEvents((prev) => [entry, ...prev].slice(0, 50)); // keep last 50
    setLastSimulatedAt(entry.simulated_at);
  }, []);

  const clearSimulated = useCallback(() => {
    setSimulatedEvents([]);
    setLastSimulatedAt(null);
  }, []);

  return (
    <SimulatorContext.Provider
      value={{ simulatedEvents, addSimulatedEvent, clearSimulated, lastSimulatedAt }}
    >
      {children}
    </SimulatorContext.Provider>
  );
}

export function useSimulator() {
  return useContext(SimulatorContext);
}
