"use client";

import { useEffect, useMemo, useState } from "react";
import { EndpointHealthChart, RetryPatternChart } from "@/components/DashboardCharts";
import ErrorBanner from "@/components/ErrorBanner";
import RecentEventsTable from "@/components/RecentEventsTable";
import { TableSkeleton } from "@/components/Skeleton";
import StatCard from "@/components/StatCard";
import { EndpointMonitor, FailTraceEvent, getEndpoints, getEvents } from "@/lib/failtrace-api";
import { useSimulator } from "@/lib/SimulatorContext";

export default function DashboardPage() {
  const [events, setEvents] = useState<FailTraceEvent[]>([]);
  const [endpoints, setEndpoints] = useState<EndpointMonitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const { simulatedEvents, lastSimulatedAt } = useSimulator();

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        setError("");
        const [eventData, endpointData] = await Promise.all([getEvents(), getEndpoints()]);
        setEvents(eventData);
        setEndpoints(endpointData);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load dashboard data");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  // Merge simulated events (as FailTraceEvent shape) on top of real events
  const mergedEvents = useMemo<FailTraceEvent[]>(() => {
    const simulatedAsFTE: FailTraceEvent[] = simulatedEvents.map((s) => ({
      event_id: s.event_id,
      endpoint_id: s.endpoint_id,
      endpoint_url: s.endpoint_url,
      status_code: s.status_code,
      retry_count: s.retry_count,
      delivery_state: s.delivery_state,
      failure_reason: s.failure_reason,
      safe_to_replay: s.safe_to_replay,
      recommended_action: s.recommended_action,
      endpoint_health_score: s.endpoint_health_score,
      replay_confidence_score: s.replay_confidence_score,
      created_at: s.simulated_at,
      attempts: [],
      explanation: s.explanation,
      features: s.features,
    }));

    // Remove any real events with same event_id that we just simulated
    const simulatedIds = new Set(simulatedAsFTE.map((e) => e.event_id));
    const filteredReal = events.filter((e) => !simulatedIds.has(e.event_id));

    return [...simulatedAsFTE, ...filteredReal];
  }, [events, simulatedEvents]);

  const stats = useMemo(() => {
    const total = mergedEvents.length;
    const failed = mergedEvents.filter(
      (event) => event.status_code < 200 || event.status_code >= 300
    ).length;
    const avgHealth = Math.round(
      mergedEvents.reduce((sum, event) => sum + event.endpoint_health_score, 0) /
        Math.max(1, total)
    );
    const unsafe = mergedEvents.filter(
      (event) => !event.safe_to_replay && event.delivery_state !== "delivered"
    ).length;
    return { total, failed, avgHealth, unsafe };
  }, [mergedEvents]);

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-wide text-[#00ff94]">Webhook operations</p>
          <h1 className="mt-2 text-2xl font-semibold text-white">Reliability Dashboard</h1>
        </div>

        {/* Live indicator when simulator has run */}
        {lastSimulatedAt && (
          <div className="flex items-center gap-2 rounded-lg border border-[#00ff94]/30 bg-[#00ff94]/5 px-3 py-2 animate-in fade-in duration-500">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00ff94] opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00ff94]" />
            </span>
            <span className="text-xs font-mono text-[#00ff94]">
              {simulatedEvents.length} simulated event{simulatedEvents.length !== 1 ? "s" : ""} live
            </span>
          </div>
        )}
      </div>

      {error && <ErrorBanner message={error} />}

      <section className="grid gap-3 md:grid-cols-4">
        <StatCard
          label="Total Events"
          value={stats.total}
          trend={simulatedEvents.length > 0 ? `incl. ${simulatedEvents.length} simulated` : "latest sampled events"}
        />
        <StatCard label="Failed Deliveries" value={stats.failed} trend="non-2xx latest attempts" tone="danger" />
        <StatCard label="Avg Health Score" value={stats.avgHealth} trend="endpoint weighted" tone="safe" />
        <StatCard label="Unsafe Replays" value={stats.unsafe} trend="blocked by risk engine" tone="warn" />
      </section>

      {loading ? (
        <TableSkeleton />
      ) : (
        <RecentEventsTable events={mergedEvents} simulatedCount={simulatedEvents.length} />
      )}

      <section className="grid gap-5 lg:grid-cols-2">
        <RetryPatternChart events={mergedEvents} />
        <EndpointHealthChart endpoints={endpoints} />
      </section>
    </div>
  );
}
