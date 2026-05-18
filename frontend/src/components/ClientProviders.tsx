"use client";

import { SimulatorProvider } from "@/lib/SimulatorContext";

export default function ClientProviders({ children }: { children: React.ReactNode }) {
  return <SimulatorProvider>{children}</SimulatorProvider>;
}
