// Host-phone mic detection for the Christmas event. A trimmed copy of the
// normal game's AudD loop (GameScreen.jsx): record ~10s clips, skip silent
// ones, send to /api/audd/identify (same server budget guard + Apple Music
// gate), and after a match sleep until near the end of that song so a whole
// evening costs a few calls per song instead of one every 18 seconds.
import { useCallback, useEffect, useRef, useState } from 'react';

const CLIP_MS = 10000;
const INTERVAL_MS = 18000;
const FALLBACK_PAUSE_MS = 60000;
const MIN_PAUSE_MS = 20000;
const MAX_PAUSE_MS = 360000;
const END_BUFFER_MS = 12000;
const WAKE_EVERY_TICKS = 8;
const SILENCE_RMS = 0.015;

export function useXmasMic(onMatch) {
  const [status, setStatus] = useState('off'); // off | requesting | listening | identifying | error
  const [error, setError] = useState('');
  const [last, setLast] = useState(null);
  const streamRef = useRef(null);
  const loopRef = useRef(null);
  const activeRef = useRef(false);
  const pausedRef = useRef(false);
  const sleepRef = useRef(null);
  const ticksRef = useRef(0);
  const lastMatchRef = useRef(null);
  const analyserRef = useRef(null);
  const ctxRef = useRef(null);
  const onMatchRef = useRef(onMatch);
  useEffect(() => { onMatchRef.current = onMatch; }, [onMatch]);

  const stop = useCallback(() => {
    activeRef.current = false;
    pausedRef.current = false;
    lastMatchRef.current = null;
    if (sleepRef.current) clearTimeout(sleepRef.current);
    if (loopRef.current) clearInterval(loopRef.current);
    sleepRef.current = null; loopRef.current = null;
    if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    if (ctxRef.current) ctxRef.current.close().catch(() => {});
    ctxRef.current = null; analyserRef.current = null;
    setStatus('off');
  }, []);

  const capture = useCallback(async (kind = 'normal') => {
    if (!activeRef.current) return;
    if (pausedRef.current && kind === 'normal') {
      ticksRef.current += 1;
      if (ticksRef.current < WAKE_EVERY_TICKS) return;
      ticksRef.current = 0;
      kind = 'wake';
    }
    try {
      const stream = streamRef.current;
      if (!stream) return;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : 'audio/ogg;codecs=opus';
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
      const analyser = analyserRef.current;
      const buf = analyser ? new Float32Array(analyser.fftSize) : null;
      let sumSq = 0, n = 0;
      const t = analyser ? setInterval(() => {
        analyser.getFloatTimeDomainData(buf);
        let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
        sumSq += s / buf.length; n += 1;
      }, 250) : null;
      await new Promise((resolve) => { recorder.onstop = resolve; recorder.start(); setTimeout(() => recorder.stop(), CLIP_MS); });
      if (t) clearInterval(t);
      if (!activeRef.current) return;
      if (n && Math.sqrt(sumSq / n) < SILENCE_RMS) { setStatus('listening'); return; }

      setStatus('identifying');
      const blob = new Blob(chunks, { type: mimeType });
      const res = await fetch('/api/audd/identify?room=XMAS', {
        method: 'POST', headers: { 'Content-Type': mimeType }, body: await blob.arrayBuffer(),
      });
      const data = await res.json();
      if (!activeRef.current) return;
      if (data.capped) {
        setError('This month\u2019s auto-detect limit is used up. Mark songs by hand below.');
        stop(); setStatus('error');
        return;
      }
      const r = data.result;
      if (r && r.title) {
        const prev = lastMatchRef.current;
        const same = prev && prev.title === r.title && prev.artist === r.artist;
        if (!same) {
          lastMatchRef.current = { title: r.title, artist: r.artist };
          setLast({ title: r.title, artist: r.artist });
          onMatchRef.current && onMatchRef.current(r.title, r.artist);
        }
        let sleep = FALLBACK_PAUSE_MS;
        if (same) sleep = MIN_PAUSE_MS;
        else if (typeof r.length === 'number' && typeof r.timecode === 'number' && r.length > 0) {
          sleep = Math.min(MAX_PAUSE_MS, Math.max(MIN_PAUSE_MS, (r.length - r.timecode) * 1000 - END_BUFFER_MS));
        }
        if (sleepRef.current) clearTimeout(sleepRef.current);
        pausedRef.current = true; ticksRef.current = 0;
        sleepRef.current = setTimeout(() => { pausedRef.current = false; sleepRef.current = null; }, sleep);
      } else if (kind === 'normal') {
        setTimeout(() => capture('retry'), 3000);
      }
      setStatus('listening');
    } catch (err) {
      if (activeRef.current) setStatus('listening');
    }
  }, [stop]);

  const start = useCallback(async () => {
    if (activeRef.current) return;
    setError(''); setStatus('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 }, video: false,
      });
      streamRef.current = stream;
      activeRef.current = true;
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) {
          const ctx = new Ctx();
          if (ctx.state === 'suspended') ctx.resume().catch(() => {});
          const an = ctx.createAnalyser(); an.fftSize = 2048;
          ctx.createMediaStreamSource(stream).connect(an);
          ctxRef.current = ctx; analyserRef.current = an;
        }
      } catch { analyserRef.current = null; }
      setStatus('listening');
      capture();
      loopRef.current = setInterval(() => capture(), INTERVAL_MS);
    } catch (err) {
      setStatus('error');
      setError(err && err.name === 'NotAllowedError'
        ? 'Microphone permission was blocked. Allow the mic for this site and try again.'
        : `Couldn't open the microphone (${err && err.message}).`);
    }
  }, [capture]);

  // "New song" — stop sleeping and listen right away.
  const nextSong = useCallback(() => {
    if (sleepRef.current) clearTimeout(sleepRef.current);
    sleepRef.current = null; pausedRef.current = false; ticksRef.current = 0; lastMatchRef.current = null;
    capture('normal');
  }, [capture]);

  useEffect(() => () => stop(), [stop]);

  return { status, error, last, start, stop, nextSong };
}
