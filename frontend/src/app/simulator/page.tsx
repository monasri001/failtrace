"use client";

import { useState } from "react";
import Link from "next/link";
import { analyzeWebhook, AnalyzeResult, formatState } from "@/lib/failtrace-api";
import { useSimulator } from "@/lib/SimulatorContext";

function _endpointUrl(endpointId: string) {
  const slug = endpointId.replace("ep_", "").replace(/_/g, "-");
  return `https://hooks.failtrace.dev/${slug}`;
}

export default function SimulatorPage() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AnalyzeResult | null>(null);
  const [toastVisible, setToastVisible] = useState(false);

  const { addSimulatedEvent } = useSimulator();

  const [formData, setFormData] = useState({
    event_id: "evt_" + Math.random().toString(36).substring(2, 8),
    endpoint_id: "ep_billing_prod",
    attempt_number: 1,
    status_code: 500,
    response_time_ms: 1200,
    payload_size_kb: 4.5,
    event_type: "webhook.event",
    priority: "normal",
    signature_valid: true,
    endpoint_active: true,
    duplicate_event: false,
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]:
        type === "checkbox"
          ? checked
          : type === "number"
          ? Number(value)
          : value,
    }));
  };

  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setResult(null);
    try {
      const res = await analyzeWebhook(formData);
      setResult(res);

      // Push into global simulator context so dashboard updates live
      addSimulatedEvent({
        ...res,
        simulated_at: new Date().toISOString(),
        endpoint_url: _endpointUrl(formData.endpoint_id),
        status_code: formData.status_code,
        retry_count: Math.max(0, formData.attempt_number - 1),
      });

      // Show a brief toast
      setToastVisible(true);
      setTimeout(() => setToastVisible(false), 5000);

      // Regenerate event_id for next run
      setFormData((prev) => ({
        ...prev,
        event_id: "evt_" + Math.random().toString(36).substring(2, 8),
      }));
    } catch (err) {
      console.error(err);
      alert("Simulation failed. Make sure backend is running.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-mono font-bold uppercase tracking-widest text-[#00ff94]">
          Live Webhook Simulator
        </h1>
        <p className="mt-1 text-sm text-[#a1a1aa]">
          Manually trigger a webhook delivery and watch the AI decision engine analyze it in real-time.
        </p>
      </div>

      {/* Dashboard-connected toast */}
      {toastVisible && (
        <div className="flex items-center justify-between rounded-lg border border-[#00ff94]/40 bg-[#00ff94]/5 px-4 py-3 animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="flex items-center gap-3">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00ff94] opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-[#00ff94]" />
            </span>
            <p className="text-sm font-mono text-[#00ff94]">
              Event pushed to dashboard — live update active
            </p>
          </div>
          <Link
            href="/"
            className="text-xs font-mono text-white border border-[#1f1f1f] bg-[#111] hover:border-[#00ff94]/40 transition-colors rounded px-3 py-1.5"
          >
            View Dashboard &rarr;
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Left Column: Form */}
        <div className="rounded-xl border border-[#1f1f1f] bg-[#111111] p-6 shadow-xl">
          <h2 className="mb-6 font-mono text-lg font-semibold text-white flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-[#3b82f6] animate-pulse"></span>
            Configure Payload
          </h2>

          <form onSubmit={handleSimulate} className="space-y-5">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-mono text-[#a1a1aa] mb-1">Event ID</label>
                <input type="text" name="event_id" value={formData.event_id} onChange={handleChange}
                  className="w-full rounded-md border border-[#27272a] bg-[#0a0a0a] px-3 py-2 text-sm text-white focus:border-[#00ff94] focus:outline-none focus:ring-1 focus:ring-[#00ff94] transition-all" required />
              </div>
              <div>
                <label className="block text-xs font-mono text-[#a1a1aa] mb-1">Endpoint ID</label>
                <input type="text" name="endpoint_id" value={formData.endpoint_id} onChange={handleChange}
                  className="w-full rounded-md border border-[#27272a] bg-[#0a0a0a] px-3 py-2 text-sm text-white focus:border-[#00ff94] focus:outline-none focus:ring-1 focus:ring-[#00ff94] transition-all" required />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-mono text-[#a1a1aa] mb-1">Event Type</label>
                <select name="event_type" value={formData.event_type} onChange={handleChange as any}
                  className="w-full rounded-md border border-[#27272a] bg-[#0a0a0a] px-3 py-2 text-sm text-white focus:border-[#00ff94] focus:outline-none focus:ring-1 focus:ring-[#00ff94] transition-all">
                  <option value="webhook.event">webhook.event</option>
                  <option value="user.created">user.created</option>
                  <option value="payment.failed">payment.failed</option>
                  <option value="subscription.updated">subscription.updated</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-mono text-[#a1a1aa] mb-1">Priority</label>
                <select name="priority" value={formData.priority} onChange={handleChange as any}
                  className="w-full rounded-md border border-[#27272a] bg-[#0a0a0a] px-3 py-2 text-sm text-white focus:border-[#00ff94] focus:outline-none focus:ring-1 focus:ring-[#00ff94] transition-all">
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-mono text-[#a1a1aa] mb-1">Status Code</label>
                <input type="number" name="status_code" value={formData.status_code} onChange={handleChange}
                  className="w-full rounded-md border border-[#27272a] bg-[#0a0a0a] px-3 py-2 text-sm text-white focus:border-[#00ff94] focus:outline-none focus:ring-1 focus:ring-[#00ff94] transition-all" required />
              </div>
              <div>
                <label className="block text-xs font-mono text-[#a1a1aa] mb-1">Attempt Number</label>
                <input type="number" name="attempt_number" value={formData.attempt_number} onChange={handleChange} min={1}
                  className="w-full rounded-md border border-[#27272a] bg-[#0a0a0a] px-3 py-2 text-sm text-white focus:border-[#00ff94] focus:outline-none focus:ring-1 focus:ring-[#00ff94] transition-all" required />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-mono text-[#a1a1aa] mb-1">Response Time (ms)</label>
                <input type="number" name="response_time_ms" value={formData.response_time_ms} onChange={handleChange}
                  className="w-full rounded-md border border-[#27272a] bg-[#0a0a0a] px-3 py-2 text-sm text-white focus:border-[#00ff94] focus:outline-none focus:ring-1 focus:ring-[#00ff94] transition-all" required />
              </div>
              <div>
                <label className="block text-xs font-mono text-[#a1a1aa] mb-1">Payload Size (KB)</label>
                <input type="number" name="payload_size_kb" step="0.1" value={formData.payload_size_kb} onChange={handleChange}
                  className="w-full rounded-md border border-[#27272a] bg-[#0a0a0a] px-3 py-2 text-sm text-white focus:border-[#00ff94] focus:outline-none focus:ring-1 focus:ring-[#00ff94] transition-all" required />
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <p className="text-xs font-mono text-[#a1a1aa] uppercase tracking-widest mb-3">Delivery Conditions</p>

              <label className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-all duration-200 ${
                formData.signature_valid ? "border-[#00ff94]/30 bg-[#00ff94]/5" : "border-red-500/40 bg-red-500/5"}`}>
                <input type="checkbox" name="signature_valid" checked={formData.signature_valid} onChange={handleChange}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#00ff94]" />
                <div>
                  <p className="text-sm font-semibold text-white">Webhook Signature Valid</p>
                  <p className="text-xs text-[#a1a1aa] mt-0.5">
                    {formData.signature_valid
                      ? "HMAC signature matches — sender is trusted and verified."
                      : "Signature mismatch — engine will flag INVALID_SIGNATURE and block all replay attempts."}
                  </p>
                </div>
              </label>

              <label className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-all duration-200 ${
                formData.endpoint_active ? "border-[#00ff94]/30 bg-[#00ff94]/5" : "border-red-500/40 bg-red-500/5"}`}>
                <input type="checkbox" name="endpoint_active" checked={formData.endpoint_active} onChange={handleChange}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#00ff94]" />
                <div>
                  <p className="text-sm font-semibold text-white">Endpoint Is Live</p>
                  <p className="text-xs text-[#a1a1aa] mt-0.5">
                    {formData.endpoint_active
                      ? "Receiving endpoint is live and reachable — normal delivery flow."
                      : "Endpoint is down or deleted — engine halts retries and penalises health score by 40 pts."}
                  </p>
                </div>
              </label>

              <label className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-all duration-200 ${
                formData.duplicate_event ? "border-yellow-500/40 bg-yellow-500/5" : "border-[#27272a] bg-transparent"}`}>
                <input type="checkbox" name="duplicate_event" checked={formData.duplicate_event} onChange={handleChange}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#00ff94]" />
                <div>
                  <p className="text-sm font-semibold text-white">Mark as Duplicate</p>
                  <p className="text-xs text-[#a1a1aa] mt-0.5">
                    {formData.duplicate_event
                      ? "Same event ID was already delivered — engine classifies as DUPLICATE and stops retrying."
                      : "First-time delivery — no duplicate detected, proceed normally."}
                  </p>
                </div>
              </label>
            </div>

            <button type="submit" disabled={loading}
              className="mt-6 w-full rounded-md bg-[#00ff94] py-3 text-sm font-bold text-black transition-transform hover:scale-[1.02] active:scale-95 disabled:opacity-50 disabled:hover:scale-100 flex items-center justify-center gap-2">
              {loading ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-black border-t-transparent"></span>
                  Processing...
                </>
              ) : (
                "Simulate Webhook & Analyze"
              )}
            </button>
          </form>
        </div>

        {/* Right Column: Results */}
        <div className="flex flex-col gap-6">
          {!result && !loading && (
            <div className="flex h-full min-h-[400px] flex-col items-center justify-center rounded-xl border border-dashed border-[#27272a] bg-[#0a0a0a] p-8 text-center text-[#52525b]">
              <div className="mb-4 rounded-full bg-[#111] p-4">
                <svg className="w-8 h-8 text-[#52525b]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <h3 className="font-mono text-lg mb-2 text-[#a1a1aa]">Awaiting Signal</h3>
              <p className="max-w-[250px] text-sm">Configure the payload and simulate an incoming webhook to see the engine real-time decision.</p>
            </div>
          )}

          {loading && (
            <div className="flex h-full min-h-[400px] flex-col items-center justify-center rounded-xl border border-[#1f1f1f] bg-[#0a0a0a] p-8">
              <div className="h-12 w-12 animate-spin rounded-full border-4 border-[#1f1f1f] border-t-[#00ff94]"></div>
              <p className="mt-4 font-mono text-sm text-[#00ff94] animate-pulse">Running Neural Rules Engine...</p>
            </div>
          )}

          {result && !loading && (
            <div className="rounded-xl border border-[#00ff94]/20 bg-gradient-to-b from-[#0a0a0a] to-[#001a0f] p-6 shadow-2xl animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="font-mono text-xl font-bold text-white">Engine Decision</h2>
                  <p className="text-xs text-[#a1a1aa] font-mono mt-1">Event: {result.event_id}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00ff94] opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00ff94]" />
                  </span>
                  <span className="text-xs font-mono text-[#00ff94]">LIVE</span>
                  <div className="ml-2 px-3 py-1 rounded-full bg-[#111] border border-[#27272a] text-xs font-mono font-bold">
                    {formatState(result.delivery_state)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 mb-8">
                <div className="rounded-lg bg-[#111] border border-[#1f1f1f] p-4">
                  <p className="text-xs font-mono text-[#a1a1aa] mb-2 uppercase">Endpoint Health</p>
                  <div className="flex items-end gap-2">
                    <span className={`text-3xl font-bold ${result.endpoint_health_score > 70 ? "text-[#00ff94]" : result.endpoint_health_score > 40 ? "text-yellow-400" : "text-red-500"}`}>
                      {result.endpoint_health_score}
                    </span>
                    <span className="text-sm text-[#52525b] mb-1">/ 100</span>
                  </div>
                </div>
                <div className="rounded-lg bg-[#111] border border-[#1f1f1f] p-4">
                  <p className="text-xs font-mono text-[#a1a1aa] mb-2 uppercase">Replay Confidence</p>
                  <div className="flex items-end gap-2">
                    <span className={`text-3xl font-bold ${result.replay_confidence_score > 70 ? "text-[#00ff94]" : result.replay_confidence_score > 40 ? "text-yellow-400" : "text-red-500"}`}>
                      {result.replay_confidence_score}
                    </span>
                    <span className="text-sm text-[#52525b] mb-1">/ 100</span>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <p className="text-xs font-mono text-[#a1a1aa] mb-1 uppercase">Recommended Action</p>
                  <p className="text-lg font-medium text-white bg-[#111] px-3 py-2 rounded border border-[#1f1f1f] inline-block">
                    {result.recommended_action}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-mono text-[#a1a1aa] mb-2 uppercase">Engine Explanation</p>
                  <ul className="space-y-2">
                    {result.explanation.map((exp, idx) => (
                      <li key={idx} className="text-sm text-[#d1d5db] flex items-start gap-2 bg-[#111]/50 p-2 rounded border border-[#1f1f1f]/50">
                        <span className="text-[#00ff94] mt-0.5">&#8627;</span>
                        {exp}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-8 pt-4 border-t border-[#1f1f1f] flex items-center justify-between">
                <p className="text-xs text-[#a1a1aa] font-mono">Dashboard updated with this event.</p>
                <Link href="/" className="text-xs text-[#00ff94] hover:underline font-mono flex items-center gap-1.5">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00ff94] opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00ff94]" />
                  </span>
                  View Live Dashboard &rarr;
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
