// Things that help while cooking: fire and pot sounds, timers, reading aloud, screen kept on.
let shared; const audio = () => { shared ||= new (window.AudioContext || window.webkitAudioContext)(); shared.resume(); return shared; };

// All sound is made from filtered noise, so there is nothing to download.
export class Sounds {
  on = false;
  toggle(on) {
    this.on = on; if (on) { audio(); this.build(); } this.out?.gain.setTargetAtTime(on ? 0.9 : 0, shared.currentTime, 0.25);
  }
  build() {
    if (this.out) return; const a = shared, out = this.out = a.createGain(); out.gain.value = 0; out.connect(a.destination);
    const buf = a.createBuffer(1, a.sampleRate * 4, a.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const layer = (type, f, q) => { const s = a.createBufferSource(), b = a.createBiquadFilter(), g = a.createGain(); s.buffer = buf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(out); s.start(0, Math.random() * 3); return g; };
    this.noise = buf; this.fire = layer('lowpass', 170, 0.4); this.fry = layer('highpass', 4800, 0.3); this.air = layer('bandpass', 900, 0.5);
  }
  // One short burst: a wood crack (bright) or a bubble (low, rising)
  pop(f, len, vol, rise = 1) {
    const a = shared, t = a.currentTime, g = a.createGain(); let s;
    if (rise > 1) { s = a.createOscillator(); s.frequency.setValueAtTime(f, t); s.frequency.exponentialRampToValueAtTime(f * rise, t + len); s.connect(g); }
    else { const b = a.createBiquadFilter(); s = a.createBufferSource(); s.buffer = this.noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 1.2; s.connect(b).connect(g); }
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0004, t + len); g.connect(this.out); s.start(t, ...(rise > 1 ? [] : [Math.random() * 3])); s.stop(t + len);
  }
  mix(m) {
    if (!this.on || !this.out) return; const { fire = 0, boil = 0, fry = 0 } = m || {}, t = shared.currentTime, set = (g, v) => g.gain.setTargetAtTime(v, t, 0.3);
    set(this.fire, fire * 0.34); set(this.fry, fry * 0.035); set(this.air, boil * 0.05);
    if (Math.random() < fire * 0.09) this.pop(1200 + Math.random() * 3800, 0.012 + Math.random() * 0.03, 0.05 + Math.random() ** 3 * 0.4);
    if (Math.random() < boil * 0.4) this.pop(130 + Math.random() * 260, 0.05 + Math.random() * 0.05, 0.05 + Math.random() * 0.06, 1.9);
  }
}

export function makeTimer(box) {
  let end = 0, tickId = 0, rang = false; const show = document.createElement('b'), more = document.createElement('button'), off = document.createElement('button');
  more.type = off.type = 'button'; more.textContent = '+1 min'; off.textContent = 'Stop';
  const close = () => { clearInterval(tickId); box.hidden = true; };
  const ring = () => { const a = audio(); for (let i = 0; i < 6; i++) { const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + i * 0.42; o.frequency.value = i % 2 ? 1175 : 880; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38); o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.4); } navigator.vibrate?.([300, 150, 300, 150, 600]); };
  const paint = () => { const s = Math.max(0, Math.ceil((end - Date.now()) / 1000)), text = s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : 'Time is up'; if (show.textContent !== text) show.textContent = text; if (!s && !rang) { rang = true; ring(); } };
  box.replaceChildren(show, more, off); box.setAttribute('aria-live', 'off'); off.onclick = close;
  more.onclick = () => { end = Math.max(end, Date.now()) + 6e4; rang = false; paint(); };
  return { start(min) { audio(); keepAwake(); end = Date.now() + min * 6e4; rang = false; box.hidden = false; clearInterval(tickId); tickId = setInterval(paint, 250); paint(); } };
}

// Keep the phone from going dark while hands are busy.
let lock = null, wanted = false;
export async function keepAwake() { wanted = true; if (lock || !navigator.wakeLock) return; try { lock = await navigator.wakeLock.request('screen'); lock.onrelease = () => { lock = null; }; } catch { lock = null; } }
document.addEventListener('visibilitychange', () => { if (wanted && !document.hidden) keepAwake(); });

export const hush = () => window.speechSynthesis?.cancel();
export function speak(text) {
  if (!text) return; hush(); const u = new SpeechSynthesisUtterance(text.replace(/(^|[^\d])½/g, '$1half a').replace(/(^|[^\d])¼/g, '$1a quarter').replace(/(^|[^\d])¾/g, '$1three quarters').replace(/½/g, ' and a half').replace(/¼/g, ' and a quarter').replace(/¾/g, ' and three quarters').replace(/(\d)–(\d)/g, '$1 to $2').replace(/\bkg\b/g, 'kilos').replace(/(\d) g\b/g, '$1 grams'));
  u.lang = 'en-GB'; u.rate = 0.95; speechSynthesis.speak(u);
}
