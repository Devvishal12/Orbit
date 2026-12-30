import React, { useEffect, useRef, useState } from 'react';

export function SpaceAmbience() {
  const buttonRef = useRef(null);
  const audioRef = useRef(null);
  const outputRef = useRef(null);
  const [volume, setVolume] = useState(70);
  const [status, setStatus] = useState('off');

  function stop() {
    const audio = audioRef.current;
    audioRef.current = null;
    audio?.pause();
    const output = outputRef.current;
    outputRef.current = null;
    if (output) void output.context.close().catch(() => {});
  }

  useEffect(() => {
    function stopWhenAway() {
      if (!audioRef.current) return;
      stop();
      setStatus('off');
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) stopWhenAway();
    });
    const viewer = buttonRef.current.closest('#solar-flight-viewer');
    observer.observe(viewer);
    window.addEventListener('pagehide', stopWhenAway);
    return () => {
      observer.disconnect();
      window.removeEventListener('pagehide', stopWhenAway);
      stop();
    };
  }, []);

  async function toggle() {
    if (audioRef.current) {
      stop();
      setStatus('off');
      return;
    }

    const audio = new Audio(new URL('../assets/space-ambience.mp3', import.meta.url));
    audio.loop = true;
    audioRef.current = audio;
    setStatus('loading');

    function showError() {
      if (audioRef.current !== audio) return;
      stop();
      setStatus('error');
    }

    audio.addEventListener('error', showError, { once: true });
    try {
      if (typeof AudioContext === 'function') {
        const context = new AudioContext();
        const gain = context.createGain();
        outputRef.current = { context, gain };
        gain.gain.value = volume / 100;
        context.createMediaElementSource(audio).connect(gain).connect(context.destination);
        await Promise.all([context.resume(), audio.play()]);
      } else {
        audio.volume = volume / 100;
        await audio.play();
      }
      if (audioRef.current === audio) setStatus('playing');
    } catch {
      showError();
    }
  }

  function adjustVolume(step) {
    const next = Math.min(100, Math.max(0, volume + step));
    setVolume(next);
    const output = outputRef.current;
    if (output) output.gain.gain.value = next / 100;
    else if (audioRef.current) audioRef.current.volume = next / 100;
  }

  const playing = status === 'playing';
  const title = {
    off: 'Play space ambience',
    loading: 'Loading space ambience… click to cancel',
    playing: 'Mute space ambience',
    error: 'Space ambience unavailable. Click to retry.',
  }[status];

  return <>
    <button ref={buttonRef} type="button" title={title} aria-label="Space ambience"
      aria-pressed={playing} aria-busy={status === 'loading'} onClick={toggle}>
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"
        fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 5 6 9H3v6h3l5 4V5Z"/>
        {playing && volume > 0 ? <path d="M15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>
          : <path d="m16 9 5 6m0-6-5 6"/>}
      </svg>
      {status === 'error' && <span className="sr-only" role="status">Space ambience unavailable. Try again.</span>}
    </button>
    {[-10, 10].map(step => {
      const down = step < 0;
      const label = down ? 'Space ambience volume down' : 'Space ambience volume up';
      return <button key={step} type="button" aria-label={label} title={`${label} (${volume}%)`}
        disabled={volume === (down ? 0 : 100)} onClick={() => adjustVolume(step)}>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"
          fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 5 5 9H2v6h3l5 4V5Zm5 7h7"/>
          {!down && <path d="M18.5 8.5v7"/>}
        </svg>
      </button>;
    })}
    <output className="sr-only" aria-live="polite">Space ambience volume {volume}%</output>
  </>;
}
