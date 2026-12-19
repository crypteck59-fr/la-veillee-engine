/**
 * Voice client — talk with the other players of the room.
 *
 * - P2P mode (default): one WebRTC connection per other member (mesh), the
 *   engine server only relays the setup messages. Fine up to ~6 people.
 * - LiveKit mode: when the server is configured for LiveKit, it sends a token
 *   and this client loads /vendor/livekit-client/livekit-client.esm.mjs.
 *
 *   const voice = new VoiceChat(client);
 *   voice.on("change", () => draw(voice.state()));
 *   await voice.join();   // asks for the microphone
 */
export class VoiceChat {
  constructor(client, { livekitModule = "/vendor/livekit-client/livekit-client.esm.mjs" } = {}) {
    this.client = client;
    this.livekitModule = livekitModule;
    this.active = false;
    this.muted = false;
    this.members = [];
    this.peers = new Map(); // playerId -> { pc, audio, makingOffer }
    this.stream = null;
    this.lk = null;
    this.handlers = new Set();
    this.error = null;
    this.unsub = [
      client.on("voice-state", (m) => this._onState(m.members)),
      client.on("rtc", (m) => this._onSignal(m.from, m.data)),
      client.on("voice-livekit", (m) => this._startLivekit(m)),
      client.on("home", () => this.leave(true)),
      client.on("left", () => this.leave(true)),
    ];
  }

  on(_event, fn) { this.handlers.add(fn); return () => this.handlers.delete(fn); }
  _changed() { for (const fn of this.handlers) fn(this.state()); }
  state() { return { active: this.active, muted: this.muted, members: this.members.slice(), mode: this.client.voiceConfig?.mode || "p2p", error: this.error, connected: [...this.peers.entries()].filter(([, p]) => p.pc?.connectionState === "connected").map(([id]) => id) }; }

  async join() {
    if (this.active) return;
    this.error = null;
    if (!navigator.mediaDevices?.getUserMedia) { this.error = "This browser cannot use a microphone here (HTTPS is required outside localhost)."; this._changed(); return; }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      this.error = e.name === "NotAllowedError" ? "Microphone access was refused." : "No microphone available.";
      this._changed();
      return;
    }
    this.active = true;
    this.client.send({ type: "voice", action: "join" });
    this._changed();
  }

  leave(silent = false) {
    if (!this.active) return;
    this.active = false;
    for (const id of [...this.peers.keys()]) this._closePeer(id);
    if (this.stream) for (const t of this.stream.getTracks()) t.stop();
    this.stream = null;
    if (this.lk) { try { this.lk.disconnect(); } catch { /* ignore */ } this.lk = null; }
    if (!silent) this.client.send({ type: "voice", action: "leave" });
    this._changed();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.stream) for (const t of this.stream.getAudioTracks()) t.enabled = !this.muted;
    if (this.lk) this.lk.localParticipant.setMicrophoneEnabled(!this.muted).catch(() => {});
    this._changed();
  }

  dispose() { this.leave(); this.unsub.forEach((u) => u()); }

  // ---------- P2P mesh ----------
  _onState(members) {
    this.members = members;
    if (this.active && this.client.voiceConfig?.mode !== "livekit") {
      const me = this.client.playerId;
      for (const id of members) {
        if (id === me || this.peers.has(id)) continue;
        // the player with the smaller id calls, the other answers
        if (me < id) this._createPeer(id, true);
      }
      for (const id of [...this.peers.keys()]) if (!members.includes(id)) this._closePeer(id);
    }
    this._changed();
  }

  _createPeer(id, initiator) {
    const pc = new RTCPeerConnection({ iceServers: this.client.voiceConfig?.iceServers || [] });
    const peer = { pc, audio: new Audio() };
    peer.audio.autoplay = true;
    this.peers.set(id, peer);
    for (const t of this.stream.getTracks()) pc.addTrack(t, this.stream);
    pc.onicecandidate = (e) => { if (e.candidate) this.client.send({ type: "rtc", to: id, data: { candidate: e.candidate } }); };
    pc.ontrack = (e) => { peer.audio.srcObject = e.streams[0]; peer.audio.play().catch(() => {}); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === "failed") this._closePeer(id); this._changed(); };
    if (initiator) {
      pc.createOffer().then((o) => pc.setLocalDescription(o)).then(() => this.client.send({ type: "rtc", to: id, data: { description: pc.localDescription } })).catch((e) => console.warn("voice offer", e));
    }
    return peer;
  }

  async _onSignal(from, data) {
    if (!this.active || !data) return;
    let peer = this.peers.get(from);
    try {
      if (data.description) {
        if (data.description.type === "offer") {
          if (!peer) peer = this._createPeer(from, false);
          await peer.pc.setRemoteDescription(data.description);
          await peer.pc.setLocalDescription(await peer.pc.createAnswer());
          this.client.send({ type: "rtc", to: from, data: { description: peer.pc.localDescription } });
        } else if (peer) await peer.pc.setRemoteDescription(data.description);
      } else if (data.candidate && peer) await peer.pc.addIceCandidate(data.candidate);
    } catch (e) { console.warn("voice signal", e); }
  }

  _closePeer(id) {
    const p = this.peers.get(id);
    if (!p) return;
    try { p.pc.close(); } catch { /* ignore */ }
    p.audio.srcObject = null;
    this.peers.delete(id);
  }

  // ---------- LiveKit ----------
  async _startLivekit({ url, token }) {
    if (!this.active) return;
    try {
      const LK = await import(this.livekitModule);
      const room = new LK.Room({ adaptiveStream: true, dynacast: true });
      room.on(LK.RoomEvent.TrackSubscribed, (track) => { if (track.kind === "audio") { const el = track.attach(); el.dataset.lve = "voice"; document.body.appendChild(el); } });
      room.on(LK.RoomEvent.TrackUnsubscribed, (track) => track.detach().forEach((el) => el.remove()));
      await room.connect(url, token);
      if (this.stream) for (const t of this.stream.getTracks()) t.stop(); // LiveKit opens its own microphone track
      this.stream = null;
      await room.localParticipant.setMicrophoneEnabled(!this.muted);
      this.lk = room;
    } catch (e) {
      this.error = "Could not connect to the LiveKit voice server.";
      console.warn("livekit", e);
    }
    this._changed();
  }
}
