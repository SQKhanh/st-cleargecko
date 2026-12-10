"use client";

import React, { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

interface SpeechBriefButtonProps {
  /** Plain-English sentences to read aloud via Web Speech API. */
  lines: string[];
  label?: string;
}

/**
 * 1-tap client-side audio briefing using window.speechSynthesis with guaranteed
 * visible fallback toast when speech synthesis or system voices are unavailable (`INV-22`, `INV-25`).
 */
export function SpeechBriefButton({
  lines,
  label = "Listen (ELI5)",
}: SpeechBriefButtonProps) {
  const [speaking, setSpeaking] = useState(false);
  const [supported, setSupported] = useState(true);
  const [fallbackNote, setFallbackNote] = useState<string | null>(null);
  const watchdogRef = useRef<number | null>(null);

  const joinedText = lines.filter(Boolean).join(". ");

  const clearWatchdog = () => {
    if (watchdogRef.current !== null) {
      window.clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
  };

  useEffect(() => {
    const ok =
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      typeof window.SpeechSynthesisUtterance !== "undefined";
    setSupported(ok);
  }, []);

  useEffect(() => {
    return () => {
      clearWatchdog();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [joinedText]);

  const toggleSpeech = () => {
    if (!joinedText) return;
    if (
      !supported ||
      typeof window === "undefined" ||
      !("speechSynthesis" in window) ||
      typeof window.SpeechSynthesisUtterance === "undefined"
    ) {
      setSpeaking(false);
      setFallbackNote("Voice audio playback is unavailable on this browser — read the 3 plain-English summary points at left.");
      return;
    }
    const synth = window.speechSynthesis;
    if (speaking) {
      clearWatchdog();
      synth.cancel();
      setSpeaking(false);
      return;
    }

    const voices = typeof synth.getVoices === "function" ? synth.getVoices() : [];
    if (voices.length === 0) {
      setSpeaking(false);
      setFallbackNote("Browser voice engine has no active TTS voices — plain-English summary shown above.");
      return;
    }

    clearWatchdog();
    setFallbackNote(null);
    synth.cancel();
    let started = false;
    const utter = new SpeechSynthesisUtterance(joinedText);
    utter.rate = 1.02;
    utter.pitch = 1;
    utter.onstart = () => {
      started = true;
      clearWatchdog();
      setSpeaking(true);
    };
    utter.onend = () => {
      clearWatchdog();
      setSpeaking(false);
    };
    utter.onerror = () => {
      clearWatchdog();
      setSpeaking(false);
      setFallbackNote("Browser voice engine could not start audio playback — summary shown above.");
    };
    setSpeaking(true);
    watchdogRef.current = window.setTimeout(() => {
      if (!started) {
        synth.cancel();
        setSpeaking(false);
        setFallbackNote("Voice playback timed out quietly on this device — read the 3 summary points above.");
      }
    }, 450);
    synth.speak(utter);
  };

  if (lines.length === 0) return null;

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={toggleSpeech}
        aria-pressed={speaking || Boolean(fallbackNote)}
        className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition sm:min-h-0 sm:px-2.5 sm:py-1 ${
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
