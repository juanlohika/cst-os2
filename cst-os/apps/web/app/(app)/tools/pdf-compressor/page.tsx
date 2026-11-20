"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/contexts/auth";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FileDown, FileText, Loader2, RotateCcw, ShieldCheck, UploadCloud } from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
const MAX_MB = 200;

type Quality = "small" | "standard" | "high";

const QUALITIES: { value: Quality; label: string; hint: string }[] = [
  { value: "small",    label: "Small · 100 dpi",    hint: "Team default. Smallest file, text stays readable." },
  { value: "standard", label: "Standard · 150 dpi", hint: "Sharper. Good for fine print." },
  { value: "high",     label: "High · 300 dpi",     hint: "For printing or archiving. Larger file." },
];

type Stage = "idle" | "uploading" | "processing" | "done";

interface Result {
  url: string;
  fileName: string;
  originalBytes: number;
  compressedBytes: number;
  pages: string;
  resizedToA4: boolean;
  keptOriginal: boolean;
}

function fmtSize(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export default function PdfCompressorPage() {
  const { token } = useAuth();
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [quality, setQuality] = useState<Quality>("small");
  const [stage, setStage] = useState<Stage>("idle");
  const [progress, setProgress] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  // Free the in-browser copy when leaving the page or starting over.
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);
  useEffect(() => () => xhrRef.current?.abort(), []);

  const pick = useCallback((f: File | undefined) => {
    if (!f) return;
    if (!/\.pdf$/i.test(f.name) && f.type !== "application/pdf") {
      toast("Only PDF files are accepted.", "error");
      return;
    }
    if (f.size > MAX_MB * 1024 * 1024) {
      toast(`This file is larger than ${MAX_MB} MB.`, "error");
      return;
    }
    setFile(f);
    setResult(null);
    setStage("idle");
  }, [toast]);

  function reset() {
    xhrRef.current?.abort();
    setFile(null);
    setResult(null);
    setStage("idle");
    setProgress(0);
    if (inputRef.current) inputRef.current.value = "";
  }

  function compress() {
    if (!file || !token) return;
    const form = new FormData();
    form.append("file", file);

    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;
    xhr.open("POST", `${API_URL}/tools/pdf/compress?quality=${quality}`);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.responseType = "blob";

    setStage("uploading");
    setProgress(0);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) setProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.upload.onload = () => setStage("processing");

    xhr.onload = async () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        const blob = xhr.response as Blob;
        const h = (k: string) => xhr.getResponseHeader(k) ?? "";
        const name = decodeURIComponent(h("X-Output-Filename")) || file.name.replace(/\.pdf$/i, "") + "_compressed.pdf";
        setResult({
          url: URL.createObjectURL(blob),
          fileName: name,
          originalBytes: Number(h("X-Original-Size")) || file.size,
          compressedBytes: Number(h("X-Compressed-Size")) || blob.size,
          pages: h("X-Page-Count"),
          resizedToA4: h("X-Resized-To-A4") === "true",
          keptOriginal: h("X-Kept-Original") === "true",
        });
        setStage("done");
      } else {
        let message = `Compression failed (${xhr.status}).`;
        try {
          const body = JSON.parse(await (xhr.response as Blob).text());
          if (body?.message) message = Array.isArray(body.message) ? body.message.join(", ") : body.message;
        } catch {}
        if (xhr.status === 413) message = `This file is larger than ${MAX_MB} MB.`;
        toast(message, "error");
        setStage("idle");
      }
    };
    xhr.onerror = () => {
      toast("Upload failed. Check your connection and try again.", "error");
      setStage("idle");
    };
    xhr.send(form);
  }

  const busy = stage === "uploading" || stage === "processing";
  const saved = result ? Math.max(0, 1 - result.compressedBytes / result.originalBytes) : 0;

  return (
    <div className="flex flex-col h-full">
      <div className="filter-bar gap-2">
        <span className="text-sm font-semibold text-foreground">PDF Compressor</span>
        <span className="text-xs text-muted-foreground">Shrink scanned PDFs such as signed contracts. No AI is used.</span>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-2xl mx-auto flex flex-col gap-4">
          {/* 1. File */}
          <div
            onDragOver={(e) => { e.preventDefault(); if (!busy) setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); if (!busy) pick(e.dataTransfer.files?.[0]); }}
            onClick={() => !busy && inputRef.current?.click()}
            className={cn(
              "rounded-lg border-2 border-dashed bg-white p-8 flex flex-col items-center justify-center gap-2 text-center transition-colors",
              busy ? "cursor-default opacity-70" : "cursor-pointer hover:border-blue-400 hover:bg-blue-50/40",
              dragOver ? "border-blue-500 bg-blue-50" : "border-gray-300",
            )}
          >
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => pick(e.target.files?.[0])}
            />
            {file ? (
              <>
                <FileText className="w-8 h-8 text-blue-600" strokeWidth={2} />
                <span className="text-sm font-medium text-foreground break-all">{file.name}</span>
                <span className="text-xs text-muted-foreground">{fmtSize(file.size)} · click or drop to choose another file</span>
              </>
            ) : (
              <>
                <UploadCloud className="w-8 h-8 text-gray-400" strokeWidth={2} />
                <span className="text-sm font-medium text-foreground">Drop a PDF here, or click to browse</span>
                <span className="text-xs text-muted-foreground">PDF only, up to {MAX_MB} MB</span>
              </>
            )}
          </div>

          {/* 2. Quality */}
          <div className="rounded-lg border border-gray-200 bg-white p-4">
            <div className="text-xs font-semibold text-foreground mb-2">Quality</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {QUALITIES.map((q) => (
                <button
                  key={q.value}
                  type="button"
                  disabled={busy}
                  onClick={() => { setQuality(q.value); if (stage === "done") { setResult(null); setStage("idle"); } }}
                  className={cn(
                    "text-left rounded-md border px-3 py-2 transition-colors",
                    quality === q.value ? "border-blue-500 bg-blue-50" : "border-gray-200 hover:bg-gray-50",
                  )}
                >
                  <div className="text-xs font-semibold text-foreground">{q.label}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">{q.hint}</div>
                </button>
              ))}
            </div>
          </div>

          {/* 3. Action / progress */}
          {stage !== "done" && (
            <div className="flex items-center gap-3">
              <Button variant="primary" size="lg" onClick={compress} disabled={!file || busy}>
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {stage === "uploading" ? `Uploading ${progress}%` : stage === "processing" ? "Compressing…" : "Compress PDF"}
              </Button>
              {busy && (
                <div className="flex-1 h-1.5 rounded bg-gray-200 overflow-hidden">
                  <div
                    className={cn("h-full bg-blue-600 transition-all", stage === "processing" && "animate-pulse")}
                    style={{ width: `${stage === "processing" ? 100 : progress}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {/* 4. Result */}
          {stage === "done" && result && (
            <div className="rounded-lg border border-green-200 bg-white p-4 flex flex-col gap-3">
              {result.keptOriginal ? (
                <p className="text-sm text-foreground">
                  This PDF is already compact. Compressing would not make it smaller, so the original is returned unchanged.
                </p>
              ) : (
                <div className="flex items-baseline gap-3 flex-wrap">
                  <span className="text-sm text-muted-foreground line-through">{fmtSize(result.originalBytes)}</span>
                  <span className="text-2xl font-semibold text-foreground">{fmtSize(result.compressedBytes)}</span>
                  <span className="text-sm font-medium text-green-700">{Math.round(saved * 100)}% smaller</span>
                </div>
              )}
              <div className="text-xs text-muted-foreground">
                {result.pages ? `${result.pages} pages · ` : ""}
                {QUALITIES.find((q) => q.value === quality)?.label}
                {result.resizedToA4 ? " · oversized phone-scan pages resized to A4" : ""}
              </div>
              <iframe
                title="Preview"
                src={result.url}
                className="w-full h-[420px] rounded border border-gray-200 bg-gray-50"
              />
              <div className="flex items-center gap-2">
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => {
                    const a = document.createElement("a");
                    a.href = result.url;
                    a.download = result.fileName;
                    a.click();
                  }}
                >
                  <FileDown className="w-4 h-4" />Download
                </Button>
                <Button variant="outline" size="lg" onClick={reset}><RotateCcw className="w-4 h-4" />Compress another</Button>
                <span className="text-[11px] text-muted-foreground truncate">{result.fileName}</span>
              </div>
            </div>
          )}

          <div className="flex items-start gap-2 text-[11px] text-muted-foreground">
            <ShieldCheck className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" strokeWidth={2} />
            <span>
              Only signed-in CST OS users can use this tool. Files are processed on our own server and deleted as soon as the
              compressed copy is sent back. Nothing is stored and no share links are created.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
