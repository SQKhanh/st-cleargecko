"use client";

import React, { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

interface SpeechBriefButtonProps {
  /** Plain-English sentences to read aloud via Web Speech API. */
  lines: string[];
  label?: string;
}

/**
 * 1-tap client-side audio briefing using window.speechSynthesis so non-technical
 * users can listen to the plain-English summary without calling external TTS APIs.
 */
export function SpeechBriefButton({
  lines,
  label = "Listen (ELI5)",
}: SpeechBriefButtonProps) {
  const [speaking, setSpeaking] = useState(false);
  const [supported, setSupported] = useState(false);

  const joinedText = lines.filter(Boolean).join(". ");

  useEffect(() => {
    setSupported(
      typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        typeof window.SpeechSynthesisUtterance !== "undefined"
    );
  }, []);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [joinedText]);

  const toggleSpeech = () => {
    if (!supported || !joinedText) return;
    const synth = window.speechSynthesis;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }

    synth.cancel();
    const utter = new SpeechSynthesisUtterance(joinedText);
    utter.rate = 1.02;
    utter.pitch = 1;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    synth.speak(utter);
  };

  if (!supported || lines.length === 0) return null;

  return (
    <button
      type="button"
      onClick={toggleSpeech}
      aria-pressed={speaking}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
        speaking
          ? "border-emerald-600 bg-emerald-600 text-white"
          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
      }`}
      title="Read plain-English safety summary aloud"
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
  );
}
