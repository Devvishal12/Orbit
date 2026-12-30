import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export function SpaceAmbience() {
  const buttonRef = useRef(null);
  const panelRef = useRef(null);
  const [open, setOpen] = useState(false);
  const audioRef = useRef(null);
  const outputRef = useRef(null);
  const [volume, setVolume] = useState(100);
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

    function onVisibilityChange() {
      if (document.hidden) stopWhenAway();
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) stopWhenAway();
    });
    const viewer = buttonRef.current.closest('#solar-flight-viewer');
    observer.observe(viewer);
    window.addEventListener('pagehide', stopWhenAway);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      observer.disconnect();
      window.removeEventListener('pagehide', stopWhenAway);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stop();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector('input').focus({ preventScroll: true });
    function dismissOutside(event) {
      if (!panelRef.current?.contains(event.target) && !buttonRef.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', dismissOutside);
    return () => document.removeEventListener('pointerdown', dismissOutside);
  }, [open]);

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

  function adjustVolume(next) {
    setVolume(next);
    const output = outputRef.current;
    if (output) output.gain.gain.value = next / 100;
    else if (audioRef.current) audioRef.current.volume = next / 100;
  }

  const playing = status === 'playing';
  const action = {
    off: 'Play ambience',
    loading: 'Cancel loading',
    playing: 'Turn sound off',
    error: 'Retry playback',
  }[status];

  return <>
    <button ref={buttonRef} type="button" title="Space ambience" aria-label="Space ambience"
      aria-expanded={open} aria-controls="fly-ambience-panel" onClick={() => setOpen(!open)}>
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"
        fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 5 6 9H3v6h3l5 4V5Z"/>
        {playing && volume > 0 ? <path d="M15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>
          : <path d="m16 9 5 6m0-6-5 6"/>}
      </svg>
    </button>
    {open && createPortal(
      <section id="fly-ambience-panel" ref={panelRef} className="fly-ambience-panel fly-controls"
        aria-label="Space ambience controls" onKeyDown={event => {
          event.stopPropagation();
          if (event.key === 'Escape') {
            setOpen(false);
            buttonRef.current?.focus();
          }
        }}>
        <div className="fly-ambience-volume">
          <label htmlFor="fly-ambience-volume">Volume</label>
          <output htmlFor="fly-ambience-volume">{volume}%</output>
        </div>
        <input id="fly-ambience-volume" type="range" min="0" max="100" value={volume}
          onChange={event => adjustVolume(event.target.valueAsNumber)}/>
        <div className="fly-ambience-track">
          <span>ORBIT Space Ambience</span>
          <button type="button" onClick={toggle}>{action}</button>
        </div>
        {status === 'error' && <span role="status">Space ambience unavailable.</span>}
      </section>,
      buttonRef.current.closest('.fly-hud-root')
    )}
  </>;
}
