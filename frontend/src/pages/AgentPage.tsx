import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bot, Send, Sparkles, Trash2 } from "lucide-react";
import { Layout } from "../components/ui/Layout";
import { Badge } from "../components/ui/Badge";
import { apiRequest } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { AIStatus, AgentAction, AgentMessage } from "../types/careeros";

const QUICK_PROMPTS = [
  "What should I learn next?",
  "Which skill is stopping me from getting an internship?",
  "Which project should I build?",
  "Am I ready to apply for this job?",
  "What should I achieve this week?",
  "How can I improve my portfolio?",
];

export const AgentPage: React.FC = () => {
  const { refreshSession } = useAuth();
  const navigate = useNavigate();
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [aiStatus, setAiStatus] = useState<AIStatus | null>(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [actionToast, setActionToast] = useState("");

  const loadHistory = async () => {
    const res = await apiRequest<{ messages: AgentMessage[]; ai_status: AIStatus }>("/api/agent/history");
    setMessages(res.messages);
    setAiStatus(res.ai_status);
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const sendMessage = async (text: string) => {
    if (!text.trim() || sending) return;
    setSending(true);
    const optimistic: AgentMessage = {
      id: `temp-${Date.now()}`,
      role: "user",
      content: text,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);
    setInput("");
    try {
      const res = await apiRequest<{ reply: AgentMessage; provider_status: AIStatus }>("/api/agent/chat", {
        method: "POST",
        body: JSON.stringify({ message: text }),
      });
      setMessages((prev) => [...prev, res.reply]);
      setAiStatus(res.provider_status);
    } finally {
      setSending(false);
    }
  };

  const executeAction = async (act: AgentAction) => {
    if (act.type === "navigate" && act.route) {
      navigate(act.route);
      return;
    }
    if (act.type === "add_milestone" && act.payload) {
      await apiRequest("/api/roadmap/milestones", {
        method: "POST",
        body: JSON.stringify(act.payload),
      });
      await refreshSession();
      setActionToast(`Added '${act.payload.title}' directly to your Roadmap!`);
      setTimeout(() => setActionToast(""), 3500);
    }
  };

  const clearHistory = async () => {
    await apiRequest("/api/agent/clear", { method: "DELETE" });
    setMessages([]);
  };

  return (
    <Layout
      title="AI Career Agent — Intelligence Layer"
      subtitle="Connected to your live database profile, Career Pulse, skill gaps, projects, and opportunities."
      actions={
        <div className="flex items-center gap-2">
          {aiStatus && (
            <Badge variant={aiStatus.mode === "live" ? "sage" : "marigold"}>
              {aiStatus.label}
            </Badge>
          )}
          <button type="button" onClick={clearHistory} className="btn-secondary px-3 py-1.5 text-xs">
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Clear History
          </button>
        </div>
      }
    >
      {aiStatus?.fallback_reason && (
        <div className="mb-4 rounded-xl border border-marigold/40 bg-marigold-soft px-4 py-2.5 text-xs text-[#7C560D]">
          <strong>Transparency Note:</strong> {aiStatus.fallback_reason}
        </div>
      )}

      {actionToast && (
        <div role="status" aria-live="polite" className="mb-4 rounded-xl border border-sage/40 bg-sage-soft px-4 py-2.5 text-xs font-semibold text-sage-dark">
          ✓ {actionToast}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Quick Prompts Sidebar */}
        <div className="editorial-card h-fit p-5 lg:col-span-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-vermilion" aria-hidden="true" />
            <h2 className="font-serif text-lg font-semibold">Diagnostic Prompts</h2>
          </div>
          <p className="mt-1 text-xs text-charcoal-muted">
            Every reply cites your real skills, Career Pulse breakdown, and active projects.
          </p>
          <div className="mt-4 space-y-2">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendMessage(q)}
                className="block w-full rounded-xl border border-ivory-border bg-white px-3.5 py-2.5 text-left text-xs font-medium text-charcoal transition hover:border-petrol hover:bg-ivory"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Conversation Thread */}
        <div className="editorial-card flex h-[620px] flex-col lg:col-span-8">
          <div role="log" aria-live="polite" aria-label="AI Career Agent conversation" className="flex-1 space-y-4 overflow-y-auto p-6">
            {messages.length === 0 ? (
              <div className="py-16 text-center">
                <Bot className="mx-auto h-10 w-10 text-petrol/40" aria-hidden="true" />
                <h3 className="mt-3 font-serif text-xl font-semibold">
                  Ask your CareerOS Co-Pilot anything
                </h3>
                <p className="mt-1 text-xs text-charcoal-muted">
                  Try clicking one of the diagnostic prompts on the left.
                </p>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-petrol text-ivory"
                        : "border border-ivory-border bg-white text-charcoal"
                    }`}
                  >
                    <div className="whitespace-pre-wrap text-xs sm:text-sm">{msg.content}</div>
                    {msg.metadata?.suggested_actions && msg.metadata.suggested_actions.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2 border-t border-ivory-border pt-2.5">
                        {msg.metadata.suggested_actions.map((act, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => executeAction(act)}
                            className="rounded-lg border border-petrol/25 bg-ivory px-2.5 py-1 text-xs font-semibold text-petrol transition hover:bg-petrol hover:text-ivory"
                          >
                            {act.type === "add_milestone" ? "+ " : "→ "}
                            {act.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="flex items-center gap-2 border-t border-ivory-border bg-ivory-paper p-4"
          >
            <label htmlFor="agent-chat-input" className="sr-only">
              Message the AI Career Agent
            </label>
            <input
              id="agent-chat-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about skill gaps, roadmap priorities, projects, or job readiness..."
              className="flex-1 rounded-xl border border-ivory-border bg-white px-4 py-2.5 text-sm focus:border-petrol focus:outline-none"
            />
            <button type="submit" disabled={sending || !input.trim()} className="btn-primary py-2.5">
              <Send className="h-4 w-4" aria-hidden="true" />
              {sending ? "Thinking..." : "Send"}
            </button>
          </form>
        </div>
      </div>
    </Layout>
  );
};
