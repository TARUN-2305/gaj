/*
 * Live voice tester for Gaj: a person (or an AI) plays the tailor, turn by turn.
 *
 * Paste into the browser console on http://localhost:8080, then tap the mic.
 * The real microphone is replaced by a virtual one:
 *
 *   await me.turn('ಲಕ್ಷ್ಮಿ ಅಕ್ಕ')   // speaks the line (Sarvam TTS) into Gaj's mic,
 *                                    // waits for Gaj to answer, then transcribes
 *                                    // Gaj's spoken reply (Sarvam STT) and returns
 *                                    // { gajSaid, screen }
 *   await me.listen()                // just wait for and transcribe Gaj's next words
 *
 * So the tester hears Gaj through speech, not by reading its text, and decides
 * the next line themselves. Test tool only; nothing here ships with the app.
 */
(() => {
  const ctx = new AudioContext();
  const dest = ctx.createMediaStreamDestination();
  const realFetch = window.fetch.bind(window);
  let pending = 0, playing = 0, lastBusy = Date.now();
  let gajAudio = [];
  const busy = () => { lastBusy = Date.now(); };
  navigator.mediaDevices.getUserMedia = async () => dest.stream;
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    if (init?.headers?.['x-me'] || !url.includes('/api/') || url.includes('/api/health')) return realFetch(input, init);
    pending++; busy();
    try {
      const res = await realFetch(input, init);
      if (url.includes('/api/tts') && res.ok) res.clone().blob().then((b) => gajAudio.push(b));
      return res;
    } finally { pending--; busy(); }
  };
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    playing++; busy();
    const end = () => { playing = Math.max(0, playing - 1); busy(); this.removeEventListener('ended', end); this.removeEventListener('pause', end); };
    this.addEventListener('ended', end); this.addEventListener('pause', end);
    return play.call(this).catch((e) => { end(); throw e; });
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const idle = async (ms, max) => { const t0 = Date.now(); while (Date.now() - t0 < max) { if (!pending && !playing && Date.now() - lastBusy > ms) return true; await sleep(100); } return false; };
  // ears: Gaj's audio → 16 kHz mono WAV → speech-to-text
  async function hear(blob) {
    const buf = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(await blob.arrayBuffer());
    const n = Math.ceil(buf.duration * 16000);
    const off = new OfflineAudioContext(1, n, 16000);
    const s = off.createBufferSource(); s.buffer = buf; s.connect(off.destination); s.start();
    const pcm = (await off.startRendering()).getChannelData(0);
    const wav = new DataView(new ArrayBuffer(44 + pcm.length * 2));
    const W = (o, t) => [...t].forEach((c, i) => wav.setUint8(o + i, c.charCodeAt(0)));
    W(0, 'RIFF'); wav.setUint32(4, 36 + pcm.length * 2, true); W(8, 'WAVEfmt '); wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true);
    wav.setUint32(24, 16000, true); wav.setUint32(28, 32000, true); wav.setUint16(32, 2, true); wav.setUint16(34, 16, true); W(36, 'data'); wav.setUint32(40, pcm.length * 2, true);
    pcm.forEach((v, i) => wav.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true));
    const r = await realFetch('/api/asr?lang=kn-IN', { method: 'POST', headers: { 'x-me': '1' }, body: wav.buffer });
    return (await r.json()).transcript;
  }
  // mouth: line → speech → virtual mic
  async function speak(line) {
    const r = await realFetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-me': '1' }, body: JSON.stringify({ text: line, speech: line, lang: 'kn-IN' }) });
    const buf = await ctx.decodeAudioData(await r.arrayBuffer());
    const src = ctx.createBufferSource(); src.buffer = buf; src.connect(dest);
    await new Promise((res) => { src.onended = res; src.start(); });
  }
  const sheet = () => { const t = document.querySelector('main').innerText; const i = t.indexOf('KELISITU'); return i < 0 ? t.slice(0, 200) : t.slice(i + 9, i + 260).replace(/\n+/g, ' · ').replace(/Type instead.*/, ''); };
  async function listen(max = 38000) {
    await idle(1800, max);
    const got = gajAudio; gajAudio = [];
    const heard = [];
    for (const b of got) heard.push(await hear(b));
    return { gajSaid: heard.join(' / ') || '(silence)', screen: sheet() };
  }
  window.me = {
    async turn(line) { if (ctx.state !== 'running') await ctx.resume(); gajAudio = []; await speak(line); await sleep(1200); return listen(); },
    listen,
  };
  return 'ready';
})();
