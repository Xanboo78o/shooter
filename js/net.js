/* =============================================================================
   net.js — Supabase Realtime, same setup as BIG PROBLEM.

   Who owns what:
     · YOU own your own position + your own bullets' hits (no input lag, ever).
     · The HOST owns the bots, the ring, and when the match ends.
     · Damage is applied by the VICTIM when they're told they were hit.
   Friends-only netcode. It trusts everybody. That's fine.
   ============================================================================= */

const SUPA_URL = 'https://wsjrcoibrigewmwospva.supabase.co';
const SUPA_KEY = 'sb_publishable_n88dYo7wUYb_utwKiQT3uQ_HGOtXDZb';

// every message type that crosses the wire
const EVENTS = ['p','f','h','k','bots','ring','start','end','pick','loot'];

export const NET = {
  me: 'p' + Math.random().toString(36).slice(2,8),
  name: '', code: '', isHost: false, online: false,
  peers: new Map(),                       // id -> {name, host}
  ch: null, client: null,
  _h: {},

  on(type, fn){ (this._h[type] ||= []).push(fn); return this; },
  fire(type, data, from){ (this._h[type] || []).forEach(fn => fn(data, from)); },

  send(type, data){
    if(!this.ch || !this.online) return;
    this.ch.send({ type:'broadcast', event:type, payload:{ d:data, f:this.me } });
  },

  async join(code, name, asHost){
    this.code = code.toUpperCase(); this.name = name; this.isHost = !!asHost;

    // eventsPerSecond MUST be raised — the default 10/s silently lags state sync
    this.client = supabase.createClient(SUPA_URL, SUPA_KEY, {
      realtime: { params: { eventsPerSecond: 40 } }
    });

    this.ch = this.client.channel('sh:' + this.code, {
      config: { broadcast: { self:false }, presence: { key: this.me } }
    });

    for(const ev of EVENTS){
      this.ch.on('broadcast', { event: ev }, msg => {
        const p = msg.payload || {};
        if(p.f === this.me) return;
        this.fire(ev, p.d, p.f);
      });
    }

    this.ch.on('presence', { event: 'sync' }, () => {
      const st = this.ch.presenceState();
      this.peers.clear();
      for(const key of Object.keys(st)){
        const m = st[key][0] || {};
        this.peers.set(key, { name: m.name || '???', host: !!m.host });
      }
      this.fire('peers', this.peers);
    });

    return new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('timed out')), 9000);
      this.ch.subscribe(async status => {
        if(status === 'SUBSCRIBED'){
          clearTimeout(t);
          this.online = true;
          await this.ch.track({ name: this.name, host: this.isHost });
          res(true);
        } else if(status === 'CHANNEL_ERROR' || status === 'TIMED_OUT'){
          clearTimeout(t); rej(new Error(status));
        }
      });
    });
  },

  leave(){
    if(this.ch) this.ch.unsubscribe();
    this.online = false; this.peers.clear();
  }
};

export function makeCode(){
  const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ';           // no I or O, they read as 1 and 0
  return Array.from({length:4}, () => L[(Math.random()*L.length)|0]).join('');
}
