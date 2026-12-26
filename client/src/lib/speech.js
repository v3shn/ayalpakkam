import { useEffect, useState } from 'react';

/** Reads text aloud with the voices already on the device. */
export function useSpeech(language) {
  const [voices, setVoices] = useState([]);
  const supported = 'speechSynthesis' in window;

  useEffect(() => {
    if (!supported) return undefined;
    // Some browsers load the voices a moment after the page.
    const load = () => setVoices(speechSynthesis.getVoices());
    load();
    speechSynthesis.addEventListener?.('voiceschanged', load);
    return () => {
      speechSynthesis.removeEventListener?.('voiceschanged', load);
      speechSynthesis.cancel();
    };
  }, [supported]);

  /** Returns false when there is no voice for the language. */
  return (text) => {
    const voice = voices.find((item) => item.lang.toLowerCase().startsWith(language));
    if (!supported || !voice) return false;
    speechSynthesis.cancel();
    const speech = new SpeechSynthesisUtterance(text);
    speech.voice = voice;
    speech.lang = voice.lang;
    speech.rate = 0.9;
    speechSynthesis.speak(speech);
    return true;
  };
}
