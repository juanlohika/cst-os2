"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft, Send, CheckCircle2, Circle, Loader2, Bot, User, Copy, Check,
} from "lucide-react";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

// ── Types ─────────────────────────────────────────────────────────────────────

interface AiApp {
  id: string;
  name: string;
  description: string | null;
  claudeMdInstruction: string | null;
  steps: Array<{ id: string; label: string; prompt: string }> | null;
  category: string;
  icon: string | null;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
}

// ── Markdown-lite renderer ────────────────────────────────────────────────────

function renderMarkdown(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/`([^`]+)`/g, '<code class="bg-gray-100 px-1 py-0.5 rounded text-xs font-mono">$1</code>')
    .replace(/^### (.+)$/gm, '<h3 class="text-sm font-bold mt-3 mb-1">$1</h3>')
    .replace(/^## (.+)$/gm, '<h2 class="text-sm font-bold mt-4 mb-1.5">$1</h2>')
    .replace(/^# (.+)$/gm, '<h1 class="text-base font-bold mt-4 mb-2">$1</h1>')
    .replace(/^[-•] (.+)$/gm, '<li class="ml-4 list-disc">$1</li>')
    .replace(/^(\d+)\. (.+)$/gm, '<li class="ml-4 list-decimal">$2</li>')
    .replace(/\n\n/g, '</p><p class="mb-2">')
    .replace(/\n/g, "<br/>");
}

// ── Message bubble ────────────────────────────────────────────────────────────

function MessageBubble({ msg }: { msg: ChatMessage }) {
  const [copied, setCopied] = useState(false);
  const isUser = msg.role === "user";

  function copyContent() {
    navigator.clipboard.writeText(msg.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className={cn("flex gap-3 group", isUser ? "flex-row-reverse" : "flex-row")}>
      <div className={cn(
        "w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5",
        isUser ? "bg-blue-600" : "bg-gray-200",
      )}>
        {isUser
          ? <User className="w-3.5 h-3.5 text-white" strokeWidth={2} />
          : <Bot className="w-3.5 h-3.5 text-gray-600" strokeWidth={2} />}
      </div>
      <div className={cn("flex flex-col gap-1 max-w-[78%]", isUser ? "items-end" : "items-start")}>
        <div className={cn(
          "relative rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
          isUser
            ? "bg-blue-600 text-white rounded-tr-sm"
            : "bg-white border border-border text-foreground rounded-tl-sm shadow-sm",
        )}>
          {isUser ? (
            <span className="whitespace-pre-wrap">{msg.content}</span>
          ) : (
            <div
              className="prose-sm"
              dangerouslySetInnerHTML={{ __html: `<p class="mb-2">${renderMarkdown(msg.content)}</p>` }}
            />
          )}
          {!isUser && (
            <button
              onClick={copyContent}
              className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-gray-100"
            >
              {copied
                ? <Check className="w-3 h-3 text-green-500" strokeWidth={2} />
                : <Copy className="w-3 h-3 text-gray-400" strokeWidth={2} />}
            </button>
          )}
        </div>
        <span className="text-[10px] text-muted-foreground px-1">
          {msg.timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </span>
      </div>
    </div>
  );
}

// ── Step Navigator ────────────────────────────────────────────────────────────

function StepNav({
  steps,
  currentStep,
}: {
  steps: Array<{ id: string; label: string; prompt: string }>;
  currentStep: number;
}) {
  return (
    <div className="flex flex-col gap-1 py-2">
      {steps.map((step, i) => (
        <div
          key={step.id}
          className={cn(
            "flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors",
            i < currentStep ? "text-green-700 bg-green-50" :
            i === currentStep ? "text-blue-700 bg-blue-50 font-medium" :
            "text-muted-foreground",
          )}
        >
          {i < currentStep ? (
            <CheckCircle2 className="w-4 h-4 text-green-500 flex-shrink-0" strokeWidth={2} />
          ) : i === currentStep ? (
            <Circle className="w-4 h-4 text-blue-500 flex-shrink-0" strokeWidth={2} fill="currentColor" fillOpacity={0.2} />
          ) : (
            <Circle className="w-4 h-4 text-gray-300 flex-shrink-0" strokeWidth={2} />
          )}
          <div>
            <div className="text-xs font-medium">{step.label}</div>
            <div className="text-[10px] text-muted-foreground">{step.prompt}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function AppRunnerPage() {
  const { code } = useParams<{ code: string }>();
  const { token, user } = useAuth();
  const { toast } = useToast();

  const [app, setApp] = useState<AiApp | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [loadingApp, setLoadingApp] = useState(true);
  const [currentStep, setCurrentStep] = useState(0);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Load app + create session
  const init = useCallback(async () => {
    if (!token || !user) return;
    setLoadingApp(true);
    try {
      const appData = await api.get<AiApp>(`/ai-apps/${code}`, token);
      setApp(appData);

      const session = await api.post<{ id: string }>(
        `/ai-apps/${code}/sessions`,
        {},
        token,
      );
      setSessionId(session.id);

      // Auto-greet
      const greeting: ChatMessage = {
        role: "assistant",
        content: `Hi! I'm **${appData.name}**. ${appData.description ?? ""}\n\nLet's get started. ${appData.steps?.[0]?.prompt ?? "What would you like to work on?"}`,
        timestamp: new Date(),
      };
      setMessages([greeting]);
    } catch (err: any) {
      toast(err?.message ?? "Failed to load app", "error");
    } finally {
      setLoadingApp(false);
    }
  }, [code, token, user, toast]);

  useEffect(() => { init(); }, [init]);

  // Auto-scroll
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  async function sendMessage() {
    if (!input.trim() || !sessionId || streaming || !token) return;

    const userMsg: ChatMessage = { role: "user", content: input.trim(), timestamp: new Date() };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setStreaming(true);

    // Placeholder for streaming response
    const assistantMsg: ChatMessage = { role: "assistant", content: "", timestamp: new Date() };
    setMessages((prev) => [...prev, assistantMsg]);

    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001"}/ai-apps/sessions/${sessionId}/message`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ content: userMsg.content }),
      });

      if (!res.ok || !res.body) throw new Error("Stream failed");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let fullContent = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = decoder.decode(value);
        const lines = text.split("\n");
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const data = JSON.parse(line.slice(6));
            if (data.chunk) {
              fullContent += data.chunk;
              setMessages((prev) => {
                const updated = [...prev];
                updated[updated.length - 1] = { ...assistantMsg, content: fullContent };
                return updated;
              });
            }
            if (data.done) {
              // Advance step
              if (app?.steps && currentStep < app.steps.length - 1) {
                setCurrentStep((s) => s + 1);
              }
            }
          } catch { /* ignore parse errors */ }
        }
      }
    } catch (err: any) {
      toast(err?.message ?? "Stream error", "error");
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setStreaming(false);
      inputRef.current?.focus();
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  if (loadingApp) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Loader2 className="w-6 h-6 animate-spin" strokeWidth={2} />
          <span className="text-sm">Loading {code}...</span>
        </div>
      </div>
    );
  }

  if (!app) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3">
        <p className="text-sm text-muted-foreground">App not found.</p>
        <Link href="/admin/ai-apps" className="text-sm text-blue-600 hover:underline">Back to AI Apps</Link>
      </div>
    );
  }

  const steps = app.steps ?? [];

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="filter-bar gap-3">
        <Link
          href="/admin/ai-apps"
          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" strokeWidth={2} />
          AI Apps
        </Link>
        <div className="w-px h-4 bg-border" />
        <Bot className="w-4 h-4 text-blue-600" strokeWidth={2} />
        <span className="text-sm font-semibold">{app.name}</span>
      </div>

      {/* Body: step nav + chat */}
      <div className="flex-1 overflow-hidden flex">
        {/* Step navigator (only if multi-step) */}
        {steps.length > 1 && (
          <div className="w-52 flex-shrink-0 border-r border-border bg-gray-50/50 overflow-y-auto px-2 py-3">
            <div className="text-xs font-semibold text-muted-foreground px-3 mb-2 uppercase tracking-wider">Progress</div>
            <StepNav steps={steps} currentStep={currentStep} />
          </div>
        )}

        {/* Chat area */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
            {messages.map((msg, i) => (
              <MessageBubble key={i} msg={msg} />
            ))}
            {streaming && messages[messages.length - 1]?.content === "" && (
              <div className="flex gap-3">
                <div className="w-7 h-7 rounded-full bg-gray-200 flex items-center justify-center flex-shrink-0">
                  <Bot className="w-3.5 h-3.5 text-gray-600" strokeWidth={2} />
                </div>
                <div className="bg-white border border-border rounded-2xl rounded-tl-sm px-3.5 py-2.5 shadow-sm">
                  <div className="flex gap-1 items-center h-5">
                    {[0, 1, 2].map((i) => (
                      <div
                        key={i}
                        className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"
                        style={{ animationDelay: `${i * 0.15}s` }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <div className="border-t border-border p-4 bg-white">
            <div className="flex gap-2 items-end">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={streaming}
                placeholder={steps[currentStep]?.prompt ?? "Type a message..."}
                rows={2}
                className={cn(
                  "flex-1 resize-none rounded-xl border border-input px-3.5 py-2.5 text-sm",
                  "focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent",
                  "placeholder:text-muted-foreground/60 transition-colors",
                  streaming && "opacity-50",
                )}
              />
              <button
                onClick={sendMessage}
                disabled={!input.trim() || streaming}
                className={cn(
                  "h-10 w-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors",
                  input.trim() && !streaming
                    ? "bg-blue-600 text-white hover:bg-blue-700"
                    : "bg-gray-100 text-gray-400 cursor-not-allowed",
                )}
              >
                {streaming
                  ? <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
                  : <Send className="w-4 h-4" strokeWidth={2} />}
              </button>
            </div>
            <p className="text-[10px] text-muted-foreground mt-1.5 px-1">
              Press Enter to send · Shift+Enter for new line · Responses are AI-generated
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
