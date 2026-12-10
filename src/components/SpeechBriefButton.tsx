"use client";

import React, { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

interface SpeechBriefButtonProps {
  /** Plain-English sentences to read aloud via Web Speech API. */
  lines: string[];
  label?: string;
}

/**
 * 1-tap client-side audio briefing using window.speechSynthesis with a visible
 * fallback toast when speech synthesis is unsupported on the device/browser (`INV-22`).
 */
export function SpeechBriefButton({
  lines,
  label = "Listen (ELI5)",
}: SpeechBriefButtonProps) {
  const [speaking, setSpeaking] = useState(false);
  const [supported, setSupported] = useState(true);
  const [fallbackNote, setFallbackNote] = useState<string | null>(null);

  const joinedText = lines.filter(Boolean).join(". ");

  useEffect(() => {
    const ok =
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      typeof window.SpeechSynthesisUtterance !== "undefined";
    setSupported(ok);
  }, []);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [joinedText]);

  const toggleSpeech = () => {
    if (!joinedText) return;
    if (!supported) {
      setFallbackNote("Voice audio playback is unavailable on this browser.");
      return;
    }
    const synth = window.speechSynthesis;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }

    setFallbackNote(null);
    synth.cancel();
    const utter = new SpeechSynthesisUtterance(joinedText);
    utter.rate = 1.02;
    utter.pitch = 1;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => {
      setSpeaking(false);
      setFallbackNote("Browser voice engine could not start audio playback.");
    };
    setSpeaking(true);
    synth.speak(utter);
  };

  if (lines.length === 0) return null;

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={toggleSpeech}
        aria-pressed={speaking}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
          speaking
            ? "border-emerald-600 bg-emerald-600 text-white"
            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
        }`}
        title={
          supported
            ? "Read plain-English safety summary aloud"
            : "Voice audio playback unavailable on this browser"
        }
      >
        {speaking ? (
          <>
            <VolumeX className="h-3.5 w-3.5" />
            Stop Audio
          </>
        ) : (
          <>
            <Volume2 className="h-3.5 w-3.5 text-emerald-600" />
            {label}
          </>
        )}
      </button>
      {fallbackNote && (
        <span
          role="status"
          data-testid="speech-fallback-toast"
          className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800"
        >
          {fallbackNote}
        </span>
      )}
    </div>
  );
}
