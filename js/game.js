/* =============================================================================
   game.js — Xanboo78o Studios
   ADAM MAKES THE ASSETS. THIS FILE MAKES THE GAME.
   Overwrite any file in assets/ with the same name, press T in game to reload.
   Everything that aims is drawn FACING RIGHT.
   ============================================================================= */
import { NET } from './net.js';
import { MAPS, RING_STAGES } from './maps.js';

const VW = 960, VH = 540;
const cv = document.getElementById('c'), ctx = cv.getContext('2d');

/* ---------------------------------------------------------------- art ---- */
export const ART = {
  player:  {f:'player.svg',        w: 46, h: 46},
  grunt:   {f:'enemy-grunt.svg',   w: 44, h: 44},
  rusher:  {f:'enemy-rusher.svg',  w: 46, h: 46},
  tank:    {f:'enemy-tank.svg',    w: 60, h: 60},
  boss:    {f:'boss.svg',          w:120, h:120},
  bullet:  {f:'bullet.svg',        w: 22, h: 11},
  ebullet: {f:'enemy-bullet.svg',  w: 16, h: 16},
  health:  {f:'pickup-health.svg', w: 28, h: 28},
  power:   {f:'pickup-power.svg',  w: 28, h: 28},
  muzzle:  {f:'muzzle.svg',        w: 34, h: 34},
  crate:   {f:'crate.svg',         w: 48, h: 48},
  floor:   {f:'floor-tile.svg',    w: 64, h: 64},
  gpistol: {f:'gun-pistol.svg',    w: 34, h: 22},
  gsmg:    {f:'gun-smg.svg',       w: 38, h: 22},
  gshotgun:{f:'gun-shotgun.svg',   w: 42, h: 22},
  gsniper: {f:'gun-sniper.svg',    w: 46, h: 22},
};

const tintCache = new Map();
function tinted(key, col){
  const k = key + col, a = ART[key];
  if(tintCache.has(k)) return tintCache.get(k);
  if(!a.ok) return null;
  const s = 3, c = document.createElement('canvas');
  c.width = a.w*s; c.height = a.h*s;
  const x = c.getContext('2d');
  x.drawImage(a.img, 0, 0, c.width, c.height);
  x.globalCompositeOperation = 'source-atop';
  x.globalAlpha = 0.5; x.fillStyle = col;
  x.fillRect(0, 0, c.width, c.height);
  tintCache.set(k, c);
  return c;
}

export function loadArt(bust){
  tintCache.clear();
  return Promise.all(Object.values(ART).map(a => new Promise(res => {
    const img = new Image();
    img.onload  = () => { a.img = img; a.ok = true;  res(); };
    img.onerror = () => { a.ok = false; res(); };          // broken art = magenta box, never a crash
    img.src = 'assets/' + a.f + (bust ? '?t=' + bust : '');
  })));
}

function sprite(key, x, y, rot, scale, flash, col){
  const a = ART[key], s = scale === undefined ? 1 : scale;
  ctx.save();
  ctx.translate(x, y);
  if(rot) ctx.rotate(rot);
  if(flash) ctx.filter = 'brightness(3) saturate(0.3)';
  const tc = col ? tinted(key, col) : null;
  if(tc) ctx.drawImage(tc, -a.w*s/2, -a.h*s/2, a.w*s, a.h*s);
  else if(a.ok) ctx.drawImage(a.img, -a.w*s/2, -a.h*s/2, a.w*s, a.h*s);
  else { ctx.fillStyle = '#ff00d0'; ctx.fillRect(-a.w*s/2, -a.h*s/2, a.w*s, a.h*s); }
  ctx.restore();
}

/* --------------------------------------------------------------- guns ---- */
const GUNS = {
  pistol:  {n:'PISTOL',  dmg:14, cd:13, spd:12, spr:0.025, pel:1, art:'gpistol',  kick:1.0, ammo:Infinity, r:900},
  smg:     {n:'SMG',     dmg: 8, cd: 5, spd:13, spr:0.075, pel:1, art:'gsmg',     kick:0.7, ammo:140,      r:800},
  shotgun: {n:'SHOTGUN', dmg: 9, cd:42, spd:11, spr:0.20,  pel:7, art:'gshotgun', kick:3.2, ammo: 28,      r:420},
  sniper:  {n:'SNIPER',  dmg:62, cd:75, spd:24, spr:0.004, pel:1, art:'gsniper',  kick:4.0, ammo: 14,      r:1600},
};

const COLS = ['#4fb3e8','#ff7ac4','#7ee081','#ffd45c','#b78cf5','#ff8a5c','#5ce8d4','#f05a7a'];
const BOTKIND = {
  grunt:  {art:'grunt',  r:20, spd:2.5, hp:100, gun:'smg',     want:240, name:'GRUNT'},
  rusher: {art:'rusher', r:20, spd:3.1, hp: 80, gun:'shotgun', want:110, name:'RUSHER'},
  tank:   {art:'tank',   r:27, spd:1.7, hp:150, gun:'sniper',  want:520, name:'TANK'},
};

/* -------------------------------------------------------------- state ---- */
const rnd = (a,b) => a + Math.random()*(b-a);
const dist = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
const clamp = (v,a,b) => v < a ? a : v > b ? b : v;

export const G = {
  state:'menu', mode:'dm', map:null, tick:0,
  me:null, peers:new Map(), bots:[], bullets:[], parts:[], drops:[],
  ring:null, cam:{x:0,y:0}, shake:{t:0,m:0}, freeze:0, banner:{t:0,txt:'',sub:''},
  killfeed:[], wave:0, waveTimer:0, queue:[], over:null, spectate:null,
};
const KILL_TARGET = 15;

function freshFighter(id, name, col){
  return { id, name, col, x:0, y:0, vx:0, vy:0, tx:0, ty:0, aim:0, hp:100,
           gun:'pistol', ammo:Infinity, alive:true, kills:0, deaths:0,
           cd:0, dash:0, dashCd:0, inv:0, flash:0, respawn:0, ghosts:[], last:0 };
}

function spawnPoint(){
  const sp = G.map.spawns;
  let best = sp[0], bd = -1;
  for(const s of sp){
    const pt = {x:s[0], y:s[1]};
    let near = 1e9;
    for(const f of fighters()) if(f.alive && f !== G.me) near = Math.min(near, dist(pt, f));
    if(near > bd){ bd = near; best = s; }
  }
  return {x: best[0] + rnd(-30,30), y: best[1] + rnd(-30,30)};
}

const fighters = () => [G.me, ...G.peers.values(), ...G.bots].filter(Boolean);
const byId = id => !G.me ? null
  : (id === G.me.id ? G.me : (G.peers.get(id) || G.bots.find(b => b.id === id)));

/* --------------------------------------------------------------- start --- */
export function startMatch(mode, botCount, seedFromHost){
  G.mode = mode;
  G.map = MAPS[mode === 'br' ? 'br' : 'dm'];
  G.bullets = []; G.parts = []; G.killfeed = []; G.over = null; G.spectate = null;
  G.tick = 0; G.wave = 0; G.waveTimer = 90; G.queue = [];

  G.drops = [];
  G.map.guns.forEach((g,i)   => G.drops.push({i:'g'+i, x:g[0], y:g[1], kind:'gun', gun:g[2], gone:0}));
  G.map.health.forEach((h,i) => G.drops.push({i:'h'+i, x:h[0], y:h[1], kind:'health', gone:0}));

  const ids = [...NET.peers.keys()].sort();
  const colIdx = Math.max(0, ids.indexOf(NET.me));
  G.me = freshFighter(NET.me, NET.name || 'YOU', COLS[colIdx % COLS.length]);
  // opening spawn is by player index, so two people never start on top of each other
  const sp0 = G.map.spawns[colIdx % G.map.spawns.length];
  G.me.x = sp0[0] + rnd(-20,20); G.me.y = sp0[1] + rnd(-20,20);

  G.peers.clear();
  for(const [id, info] of NET.peers){
    if(id === NET.me) continue;
    const ci = [...NET.peers.keys()].sort().indexOf(id);
    const f = freshFighter(id, info.name, COLS[ci % COLS.length]);
    f.x = f.tx = G.map.w/2; f.y = f.ty = G.map.h/2;
    G.peers.set(id, f);
  }

  G.bots = [];
  if(NET.isHost || mode === 'solo'){
    const kinds = Object.keys(BOTKIND);
    for(let i=0;i<botCount;i++){
      const k = kinds[i % kinds.length];
      const b = freshFighter('b'+i, BOTKIND[k].name + ' ' + (i+1), '#ffffff');
      b.bot = true; b.kind = k; b.hp = BOTKIND[k].hp; b.gun = BOTKIND[k].gun;
      b.ammo = Infinity; b.st = 0; b.timer = rnd(20,90); b.strafe = Math.random() < 0.5 ? 1 : -1;
      // start every bot on its OWN spawn — two bots on one point just execute
      // each other in the first five seconds and the lobby empties
      const s = G.map.spawns[(ids.length + i) % G.map.spawns.length];
      b.x = s[0] + rnd(-60,60); b.y = s[1] + rnd(-60,60);
      G.bots.push(b);
    }
  }

  if(mode === 'br'){
    G.ring = { x:G.map.w/2, y:G.map.h/2, r:Math.hypot(G.map.w,G.map.h)/2,
               tx:G.map.w/2, ty:G.map.h/2, tr:RING_STAGES[0].r,
               stage:0, phase:'wait', t:RING_STAGES[0].wait, ox:0, oy:0, or:0 };
    banner('BATTLE ROYALE', 'last one standing');
  } else if(mode === 'dm'){
    G.ring = null; banner('DEATHMATCH', 'first to ' + KILL_TARGET);
  } else {
    G.ring = null; banner('SURVIVAL', 'how long can you last');
  }

  G.state = 'play';
}

function banner(txt, sub){ G.banner = {t:150, txt, sub: sub || ''}; }

/* --------------------------------------------------------------- feel ---- */
function kick(m, f){ G.shake.m = Math.max(G.shake.m, m); G.shake.t = Math.max(G.shake.t, 10); G.freeze = Math.max(G.freeze, f||0); }
function burst(x, y, col, n, spd){
  for(let i=0;i<n;i++){
    const a = rnd(0,Math.PI*2), s = rnd(spd*0.3, spd);
    G.parts.push({x, y, vx:Math.cos(a)*s, vy:Math.sin(a)*s, life:rnd(14,30), col, sz:rnd(2,5)});
  }
}
function feed(txt){ G.killfeed.unshift({txt, t:260}); if(G.killfeed.length > 5) G.killfeed.pop(); }

/* -------------------------------------------------------------- input ---- */
const keys = {};
let mouse = {x:0, y:0, down:false};
const pointers = new Map();
let view = {s:1, ox:0, oy:0}, dpr = 1;

export function fit(){
  dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.floor(innerWidth*dpr); cv.height = Math.floor(innerHeight*dpr);
  cv.style.width = innerWidth+'px'; cv.style.height = innerHeight+'px';
  const s = Math.min(innerWidth/VW, innerHeight/VH);
  view = {s, ox:(innerWidth - VW*s)/2, oy:(innerHeight - VH*s)/2};
}
addEventListener('resize', fit); fit();

const toView = e => ({x:(e.clientX - view.ox)/view.s, y:(e.clientY - view.oy)/view.s});

addEventListener('keydown', e => {
  keys[e.code] = true;
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault();
  if(e.code === 'KeyT'){ loadArt(Date.now()); banner('ART RELOADED', ''); }
});
addEventListener('keyup', e => { keys[e.code] = false; });

cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId);
  const v = toView(e);
  pointers.set(e.pointerId, {sx:v.x, sy:v.y, x:v.x, y:v.y, left:v.x < VW/2});
  if(e.pointerType === 'mouse'){ mouse.down = true; mouse.x = v.x; mouse.y = v.y; }
});
cv.addEventListener('pointermove', e => {
  const v = toView(e); const p = pointers.get(e.pointerId);
  if(p){ p.x = v.x; p.y = v.y; }
  if(e.pointerType === 'mouse'){ mouse.x = v.x; mouse.y = v.y; }
});
const release = e => { pointers.delete(e.pointerId); if(e.pointerType === 'mouse') mouse.down = false; };
cv.addEventListener('pointerup', release);
cv.addEventListener('pointercancel', release);
addEventListener('contextmenu', e => e.preventDefault());

function readInput(){
  let mx = 0, my = 0, firing = mouse.down, aimPt = null;
  if(keys.KeyA || keys.ArrowLeft)  mx -= 1;
  if(keys.KeyD || keys.ArrowRight) mx += 1;
  if(keys.KeyW || keys.ArrowUp)    my -= 1;
  if(keys.KeyS || keys.ArrowDown)  my += 1;
  for(const p of pointers.values()){
    if(p.left){ const dx = p.x-p.sx, dy = p.y-p.sy, d = Math.hypot(dx,dy);
                if(d > 8){ mx = dx/d; my = dy/d; } }
    else { aimPt = p; firing = true; }
  }
  const m = Math.hypot(mx,my);
  if(m > 1){ mx /= m; my /= m; }
  const av = aimPt || mouse;
  return { mx, my, firing, ax: av.x + G.cam.x, ay: av.y + G.cam.y };
}

/* ------------------------------------------------------------ shooting --- */
function shoot(f){
  const g = GUNS[f.gun];
  if(f.ammo <= 0){ f.gun = 'pistol'; f.ammo = Infinity; }
  // bots aim like people, not like turrets — without this they never miss and
  // every fight, theirs or yours, is over the instant it starts
  const spr = g.spr + (f.bot ? 0.11 : 0);
  const angs = [];
  for(let i=0;i<g.pel;i++) angs.push(f.aim + rnd(-spr, spr));
  spawnBullets(f.id, f.x, f.y, angs, f.gun);
  f.cd = g.cd; f.flash = 5;
  f.vx -= Math.cos(f.aim)*g.kick; f.vy -= Math.sin(f.aim)*g.kick;
  if(f.ammo !== Infinity) f.ammo--;
  if(f === G.me){ kick(g.kick*1.6, 0); NET.send('f', {x:f.x, y:f.y, a:f.aim, g:f.gun, n:angs.length}); }
  else if(f.bot && NET.isHost) NET.send('f', {x:f.x, y:f.y, a:f.aim, g:f.gun, n:angs.length, b:f.id});
}

function spawnBullets(owner, x, y, angs, gun){
  const g = GUNS[gun];
  for(const a of angs){
    G.bullets.push({ x: x + Math.cos(a)*24, y: y + Math.sin(a)*24,
                     px:x, py:y, vx:Math.cos(a)*g.spd, vy:Math.sin(a)*g.spd,
                     life: Math.round(g.r/g.spd), dmg:g.dmg, owner,
                     mine: owner === G.me.id ||
                           ((NET.isHost || G.mode === 'solo') && String(owner)[0] === 'b') });
  }
}

function takeHit(f, dmg, by){
  if(!f.alive || f.inv > 0) return;
  // bots hitting bots do a quarter damage — otherwise the FFA is over in 90 seconds
  // and there's nobody left for you to fight. (Same lesson as CARDBOARD WARFARE.)
  const src = byId(by);
  if(f.bot && src && src.bot) dmg *= 0.18;
  f.hp -= dmg; f.flash = 5;
  burst(f.x, f.y, '#ff7070', 8, 4);
  if(f === G.me) kick(7, 2);
  if(f.hp <= 0) die(f, by);
}

function die(f, by){
  f.alive = false; f.hp = 0; f.deaths++;
  burst(f.x, f.y, f.col, 34, 8);
  const killer = byId(by);
  if(killer) killer.kills++;
  feed((killer ? killer.name : '???') + '  ×  ' + f.name);
  if(f === G.me){
    kick(16, 6);
    NET.send('k', {v:f.id, by});
    if(G.mode === 'dm') f.respawn = 170;                 // survival + BR are one life
    else { G.spectate = killer && killer.alive ? killer.id : null; banner('YOU ARE DOWN', ''); }
  } else if(f.bot && (NET.isHost || G.mode === 'solo')){
    if(NET.isHost) NET.send('k', {v:f.id, by});
    if(G.mode === 'dm') f.respawn = 170;
  }
  checkOver();
}

function checkOver(){
  if(G.over) return;
  if(G.mode === 'dm'){
    for(const f of fighters()) if(f.kills >= KILL_TARGET){ finish(f.name + ' WINS', f.id); return; }
  } else if(G.mode === 'br'){
    const alive = fighters().filter(f => f.alive);
    if(alive.length === 1) finish(alive[0].name + ' WINS', alive[0].id);
    else if(alive.length === 0) finish('EVERYBODY DIED', null);
  }
}
function finish(txt, who){
  G.over = {txt, who};
  if(NET.isHost || G.mode === 'solo') NET.send('end', {txt, who});
  banner(txt, 'press R');
}

/* ------------------------------------------------------------ movement --- */
function moveFighter(f, r){
  f.x += f.vx; f.y += f.vy;
  f.x = clamp(f.x, r, G.map.w - r); f.y = clamp(f.y, r, G.map.h - r);
  for(const c of G.map.crates){
    const dx = f.x - c[0], dy = f.y - c[1], d = Math.hypot(dx,dy);
    if(d < r + 24 && d > 0){ const a = Math.atan2(dy,dx);
      f.x = c[0] + Math.cos(a)*(r+24); f.y = c[1] + Math.sin(a)*(r+24); }
  }
}

/* -------------------------------------------------------------- update --- */
export function update(){
  G.tick++;
  if(G.freeze > 0){ G.freeze--; return; }
  if(G.shake.t > 0){ G.shake.t--; G.shake.m *= 0.86; }
  if(G.banner.t > 0) G.banner.t--;
  for(const k of G.killfeed) k.t--;
  G.killfeed = G.killfeed.filter(k => k.t > 0);
  if(G.state !== 'play') return;

  const me = G.me;

  /* ---- me ---- */
  if(me.alive){
    const inp = readInput();
    me.aim = Math.atan2(inp.ay - me.y, inp.ax - me.x);
    const spd = 3.6;
    me.vx += (inp.mx*spd - me.vx) * 0.22;
    me.vy += (inp.my*spd - me.vy) * 0.22;

    if(keys.Space && me.dashCd <= 0){
      const d = Math.hypot(inp.mx, inp.my);
      const ax = d ? inp.mx/d : Math.cos(me.aim), ay = d ? inp.my/d : Math.sin(me.aim);
      me.vx = ax*14; me.vy = ay*14; me.dash = 11; me.dashCd = 52; me.inv = Math.max(me.inv, 16);
      kick(4, 0);
    }
    if(me.dash > 0){ me.dash--; me.ghosts.push({x:me.x, y:me.y, a:me.aim, life:12}); }
    if(me.dashCd > 0) me.dashCd--;
    if(me.inv > 0) me.inv--;
    if(me.cd > 0) me.cd--;
    if(me.flash > 0) me.flash--;
    if(inp.firing && me.cd <= 0) shoot(me);
    moveFighter(me, 19);

    for(const d of G.drops){
      if(d.gone > 0) continue;
      if(Math.hypot(me.x-d.x, me.y-d.y) < 30){
        if(d.kind === 'gun'){ me.gun = d.gun; me.ammo = GUNS[d.gun].ammo; burst(d.x,d.y,'#ffe066',12,4); }
        else { if(me.hp >= 100) continue; me.hp = Math.min(100, me.hp + 35); burst(d.x,d.y,'#6ee08a',12,4); }
        d.gone = G.mode === 'br' ? 1e9 : 720;
        NET.send('pick', {i:d.i});
      }
    }
  } else if(me.respawn > 0){
    if(--me.respawn <= 0){
      const sp = spawnPoint();
      Object.assign(me, {x:sp.x, y:sp.y, vx:0, vy:0, hp:100, alive:true, inv:70, gun:'pistol', ammo:Infinity});
    }
  }
  me.ghosts = me.ghosts.filter(g => --g.life > 0);

  /* ---- ring ---- */
  if(G.ring && (NET.isHost || G.mode === 'solo')) stepRing();
  if(G.ring && G.ring.phase === 'sync' && G.ring.nr !== undefined){
    G.ring.x += (G.ring.nx - G.ring.x) * 0.08;
    G.ring.y += (G.ring.ny - G.ring.y) * 0.08;
    G.ring.r += (G.ring.nr - G.ring.r) * 0.08;
  }
  if(G.ring && G.ring.phase === 'move'){
    const k = 1 - G.ring.t / G.ring.dur;
    G.ring.x = G.ring.ox + (G.ring.tx - G.ring.ox)*k;
    G.ring.y = G.ring.oy + (G.ring.ty - G.ring.oy)*k;
    G.ring.r = G.ring.or + (G.ring.tr - G.ring.or)*k;
  }
  if(G.ring && me.alive && G.tick % 10 === 0){
    const d = Math.hypot(me.x - G.ring.x, me.y - G.ring.y);
    if(d > G.ring.r){ me.hp -= 2 + G.ring.stage; if(me.hp <= 0) die(me, me.id); }
  }

  /* ---- remote players: glide toward what they last told us ---- */
  for(const p of G.peers.values()){
    p.x += (p.tx - p.x) * 0.3;
    p.y += (p.ty - p.y) * 0.3;
    if(p.flash > 0) p.flash--;
    p.ghosts = [];
  }

  /* ---- bots (host only) ---- */
  if(NET.isHost || G.mode === 'solo') updateBots();
  else for(const b of G.bots){ b.x += (b.tx - b.x)*0.3; b.y += (b.ty - b.y)*0.3; if(b.flash>0) b.flash--; }

  /* ---- survival waves ---- */
  if(G.mode === 'solo' && !G.over){
    const live = G.bots.filter(b => b.alive).length;
    if(live === 0 && G.queue.length === 0){
      if(--G.waveTimer <= 0){ G.wave++; nextSurvivalWave(); G.waveTimer = 180; }
    } else if(G.queue.length && G.tick % 40 === 0){
      reviveBot(G.queue.pop());
    }
    if(!me.alive && me.respawn <= 0 && !G.over) finish('YOU LASTED ' + G.wave + ' WAVES', null);
  }

  /* ---- bullets ---- */
  for(let i=G.bullets.length-1;i>=0;i--){
    const b = G.bullets[i];
    b.px = b.x; b.py = b.y; b.x += b.vx; b.y += b.vy;
    let gone = --b.life <= 0 || b.x < 0 || b.x > G.map.w || b.y < 0 || b.y > G.map.h;
    if(!gone) for(const c of G.map.crates){
      if(Math.hypot(b.x-c[0], b.y-c[1]) < 26){ burst(b.x,b.y,'#b98a52',4,3); gone = true; break; }
    }
    if(!gone && b.mine){
      for(const f of fighters()){
        if(!f.alive || f.id === b.owner) continue;
        if(Math.hypot(b.x-f.x, b.y-f.y) < 20){
          if(f === G.me || (f.bot && NET.isHost)) takeHit(f, b.dmg, b.owner);
          else { f.flash = 5; burst(b.x,b.y,'#ff7070',6,4); }
          NET.send('h', {t:f.id, d:b.dmg, by:b.owner});
          f.vx += b.vx*0.06; f.vy += b.vy*0.06;
          gone = true; break;
        }
      }
    }
    if(gone) G.bullets.splice(i,1);
  }

  /* ---- drops respawn ---- */
  for(const d of G.drops) if(d.gone > 0 && d.gone < 1e8) d.gone--;

  for(let i=G.parts.length-1;i>=0;i--){
    const p = G.parts[i];
    p.x += p.vx; p.y += p.vy; p.vx *= 0.92; p.vy *= 0.92;
    if(--p.life <= 0) G.parts.splice(i,1);
  }

  /* ---- camera ---- */
  const eye = (!me.alive && G.spectate && byId(G.spectate)) || me;
  G.cam.x += ((eye.x - VW/2) - G.cam.x) * 0.14;
  G.cam.y += ((eye.y - VH/2) - G.cam.y) * 0.14;
  G.cam.x = clamp(G.cam.x, 0, Math.max(0, G.map.w - VW));
  G.cam.y = clamp(G.cam.y, 0, Math.max(0, G.map.h - VH));

  /* ---- talk ---- */
  if(NET.online && G.tick % 3 === 0)
    NET.send('p', {x:Math.round(me.x), y:Math.round(me.y), a:+me.aim.toFixed(2),
                   h:me.hp, g:me.gun, l:me.alive?1:0, k:me.kills});
  if(NET.isHost && NET.online && G.tick % 3 === 0)
    NET.send('bots', G.bots.map(b => [b.id, Math.round(b.x), Math.round(b.y),
                                      +b.aim.toFixed(2), b.hp, b.alive?1:0, b.kind, b.kills]));
  if(NET.isHost && NET.online && G.ring && G.tick % 30 === 0)
    NET.send('ring', {x:G.ring.x|0, y:G.ring.y|0, r:G.ring.r|0, s:G.ring.stage});
}

function stepRing(){
  const R = G.ring, st = RING_STAGES[R.stage];
  if(R.phase === 'wait'){
    if(--R.t <= 0){
      const next = RING_STAGES[Math.min(R.stage+1, RING_STAGES.length-1)];
      const drift = Math.max(0, R.r - next.r) * 0.45;
      const a = rnd(0, Math.PI*2);
      R.ox = R.x; R.oy = R.y; R.or = R.r;
      R.tx = clamp(R.x + Math.cos(a)*drift, next.r, G.map.w - next.r);
      R.ty = clamp(R.y + Math.sin(a)*drift, next.r, G.map.h - next.r);
      R.tr = next.r;
      R.phase = 'move'; R.t = st.move; R.dur = st.move;
      banner('THE RING IS CLOSING', '');
    }
  } else {
    if(--R.t <= 0){
      R.x = R.tx; R.y = R.ty; R.r = R.tr;
      R.stage = Math.min(R.stage+1, RING_STAGES.length-1);
      R.phase = 'wait'; R.t = RING_STAGES[R.stage].wait;
    }
  }
}

function nextSurvivalWave(){
  const kinds = ['grunt','grunt','rusher','grunt','tank','rusher'];
  const n = Math.min(14, 3 + G.wave*2);
  G.queue = [];
  for(let i=0;i<n;i++) G.queue.push(kinds[(i + G.wave) % kinds.length]);
  banner('WAVE ' + G.wave, '');
  if(G.bots.length === 0) for(let i=0;i<14;i++){
    const b = freshFighter('b'+i, 'BOT', '#fff');
    b.bot = true; b.alive = false; b.hp = 0; b.kind = 'grunt'; b.st = 0; b.timer = 0;
    b.strafe = Math.random() < 0.5 ? 1 : -1;
    G.bots.push(b);
  }
}
function reviveBot(kind){
  const b = G.bots.find(b => !b.alive && b.respawn <= 0);
  if(!b) return;
  const K = BOTKIND[kind];
  const s = G.map.spawns[(Math.random()*G.map.spawns.length)|0];
  Object.assign(b, {kind, hp:K.hp, gun:K.gun, alive:true, x:s[0], y:s[1], vx:0, vy:0,
                    name:K.name, cd:20, timer:rnd(20,60)});
}

function updateBots(){
  for(const b of G.bots){
    if(!b.alive){
      if(b.respawn > 0 && --b.respawn <= 0 && G.mode === 'dm'){
        const K = BOTKIND[b.kind], s = G.map.spawns[(Math.random()*G.map.spawns.length)|0];
        Object.assign(b, {hp:K.hp, alive:true, x:s[0], y:s[1], vx:0, vy:0, gun:K.gun, inv:40});
      }
      continue;
    }
    const K = BOTKIND[b.kind];
    if(b.flash > 0) b.flash--;
    if(b.cd > 0) b.cd--;
    if(b.inv > 0) b.inv--;

    // pick a target: nearest living thing that isn't me
    let tgt = null, td = 1e9;
    for(const f of fighters()){
      if(!f.alive || f === b) continue;
      if(G.mode === 'solo' && f.bot) continue;         // survival: bots only want you
      const d = dist(b, f);
      if(d < td){ td = d; tgt = f; }
    }
    if(!tgt){ b.vx *= 0.9; b.vy *= 0.9; moveFighter(b, K.r); continue; }

    const ang = Math.atan2(tgt.y - b.y, tgt.x - b.x);
    b.aim = ang;
    const push = td > K.want*1.15 ? 1 : td < K.want*0.75 ? -1 : 0;
    if(--b.timer <= 0){ b.strafe *= -1; b.timer = rnd(50,120); }
    const sx = Math.cos(ang + Math.PI/2)*b.strafe*0.55, sy = Math.sin(ang + Math.PI/2)*b.strafe*0.55;
    b.vx += ((Math.cos(ang)*push + sx) * K.spd - b.vx) * 0.07;
    b.vy += ((Math.sin(ang)*push + sy) * K.spd - b.vy) * 0.07;

    // stay inside the ring
    if(G.ring){
      const dr = Math.hypot(b.x - G.ring.x, b.y - G.ring.y);
      if(dr > G.ring.r - 90){
        const a = Math.atan2(G.ring.y - b.y, G.ring.x - b.x);
        b.vx += Math.cos(a)*1.4; b.vy += Math.sin(a)*1.4;
      }
      if(dr > G.ring.r && G.tick % 10 === 0){ b.hp -= 2 + G.ring.stage; if(b.hp <= 0) die(b, b.id); }
    }

    for(const o of G.bots){
      if(o === b || !o.alive) continue;
      const d = dist(b,o);
      if(d > 0 && d < K.r*2){ const a = Math.atan2(b.y-o.y, b.x-o.x);
        b.vx += Math.cos(a)*0.35; b.vy += Math.sin(a)*0.35; }
    }
    moveFighter(b, K.r);
    if(b.cd <= 0 && td < GUNS[b.gun].r * 0.75) shoot(b);
  }
}

/* ---------------------------------------------------------------- draw --- */
export function draw(){
  ctx.setTransform(1,0,0,1,0,0);
  ctx.fillStyle = '#0d0b14'; ctx.fillRect(0,0,cv.width,cv.height);
  if(G.state !== 'play'){ return; }

  const sx = G.shake.t > 0 ? rnd(-G.shake.m, G.shake.m) : 0;
  const sy = G.shake.t > 0 ? rnd(-G.shake.m, G.shake.m) : 0;
  ctx.setTransform(view.s*dpr, 0, 0, view.s*dpr, (view.ox+sx)*dpr, (view.oy+sy)*dpr);
  ctx.save();
  ctx.beginPath(); ctx.rect(0,0,VW,VH); ctx.clip();
  ctx.translate(-Math.round(G.cam.x), -Math.round(G.cam.y));

  const c0x = Math.floor(G.cam.x/64)*64, c0y = Math.floor(G.cam.y/64)*64;
  const t = ART.floor;
  for(let y=c0y; y<G.cam.y+VH+64; y+=64) for(let x=c0x; x<G.cam.x+VW+64; x+=64){
    if(t.ok) ctx.drawImage(t.img, x, y, 64, 64);
    else { ctx.fillStyle = '#232033'; ctx.fillRect(x,y,64,64); }
  }

  // 78. never explained.
  ctx.font = 'bold 190px ui-monospace,monospace'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.03)'; ctx.fillText('78', G.map.w/2, G.map.h/2 + 70);

  ctx.strokeStyle = '#2b2740'; ctx.lineWidth = 5; ctx.strokeRect(0,0,G.map.w,G.map.h);

  for(const d of G.drops){
    if(d.gone > 0) continue;
    const bob = Math.sin(G.tick/22 + d.x)*3;
    if(d.kind === 'gun') sprite(GUNS[d.gun].art, d.x, d.y + bob, 0, 1);
    else sprite('health', d.x, d.y + bob, 0, 1);
  }
  for(const c of G.map.crates) sprite('crate', c[0], c[1], 0, 1);

  ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(159,232,255,0.32)'; ctx.lineWidth = 3;
  for(const b of G.bullets){ ctx.beginPath(); ctx.moveTo(b.px,b.py); ctx.lineTo(b.x,b.y); ctx.stroke(); }
  for(const b of G.bullets) sprite('bullet', b.x, b.y, Math.atan2(b.vy,b.vx), 1);

  for(const b of G.bots) if(b.alive) drawFighter(b, BOTKIND[b.kind].art, null);
  for(const p of G.peers.values()) if(p.alive) drawFighter(p, 'player', p.col);
  for(const g of G.me.ghosts){ ctx.globalAlpha = g.life/22; sprite('player', g.x, g.y, g.a, 1, false, G.me.col); ctx.globalAlpha = 1; }
  if(G.me.alive && !(G.me.inv > 0 && Math.floor(G.me.inv/4) % 2)) drawFighter(G.me, 'player', G.me.col, true);

  for(const p of G.parts){
    ctx.globalAlpha = Math.min(1, p.life/16);
    ctx.fillStyle = p.col; ctx.fillRect(p.x-p.sz/2, p.y-p.sz/2, p.sz, p.sz);
  }
  ctx.globalAlpha = 1;

  if(G.ring){
    ctx.save();
    ctx.beginPath(); ctx.rect(G.cam.x-10, G.cam.y-10, VW+20, VH+20);
    ctx.arc(G.ring.x, G.ring.y, G.ring.r, 0, Math.PI*2, true);
    ctx.fillStyle = 'rgba(140,40,90,0.30)'; ctx.fill('evenodd');
    ctx.restore();
    ctx.strokeStyle = '#ff5a9e'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(G.ring.x, G.ring.y, G.ring.r, 0, Math.PI*2); ctx.stroke();
    if(G.ring.phase === 'wait'){
      ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 2; ctx.setLineDash([12,10]);
      ctx.beginPath(); ctx.arc(G.ring.tx, G.ring.ty, G.ring.tr, 0, Math.PI*2); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  ctx.restore();
  drawHud();
}

function drawFighter(f, art, col, isMe){
  if(isMe){ ctx.fillStyle = 'rgba(0,0,0,0.35)';
            ctx.beginPath(); ctx.ellipse(f.x, f.y+19, 19, 7, 0, 0, Math.PI*2); ctx.fill(); }
  sprite(art, f.x, f.y, f.aim, 1, f.flash > 0, col);
  if(f.flash > 0 || (f === G.me && f.cd > GUNS[f.gun].cd - 6))
    sprite('muzzle', f.x + Math.cos(f.aim)*28, f.y + Math.sin(f.aim)*28, f.aim, 1);

  if(isMe){
    const k = f.hp/100;
    ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.arc(f.x, f.y, 27, 0, Math.PI*2); ctx.stroke();
    ctx.strokeStyle = k > 0.5 ? '#6ee08a' : k > 0.25 ? '#ffc44d' : '#ff5a5a';
    ctx.beginPath(); ctx.arc(f.x, f.y, 27, -Math.PI/2, -Math.PI/2 + Math.PI*2*k); ctx.stroke();
  } else {
    ctx.font = '11px ui-monospace,monospace'; ctx.textAlign = 'center';
    ctx.fillStyle = f.bot ? '#8f89ab' : (col || '#fff');
    ctx.fillText(f.name, f.x, f.y - 30);
    const w = 32, k = clamp(f.hp/(f.bot ? BOTKIND[f.kind].hp : 100), 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(f.x-w/2, f.y-26, w, 4);
    ctx.fillStyle = k > 0.5 ? '#6ee08a' : k > 0.25 ? '#ffc44d' : '#ff5a5a';
    ctx.fillRect(f.x-w/2, f.y-26, w*k, 4);
  }
}

function drawHud(){
  const me = G.me;
  ctx.textAlign = 'left'; ctx.font = '15px ui-monospace,monospace'; ctx.fillStyle = '#8f89ab';

  const g = GUNS[me.gun];
  ctx.fillText(g.n + (me.ammo === Infinity ? '' : '  ' + me.ammo), 18, VH - 20);

  ctx.textAlign = 'right';
  if(G.mode === 'br'){
    const alive = fighters().filter(f => f.alive).length;
    ctx.fillText(alive + ' ALIVE', VW - 18, 30);
  } else if(G.mode === 'solo'){
    ctx.fillText('WAVE ' + Math.max(1,G.wave), VW - 18, 30);
  } else {
    const board = fighters().sort((a,b) => b.kills - a.kills).slice(0,4);
    let y = 30;
    for(const f of board){
      ctx.fillStyle = f === me ? '#e8e4f5' : '#8f89ab';
      ctx.fillText(f.kills + '  ' + f.name, VW - 18, y); y += 19;
    }
  }

  ctx.textAlign = 'left'; ctx.fillStyle = '#6f6a86'; ctx.font = '12px ui-monospace,monospace';
  let y = 30;
  for(const k of G.killfeed){ ctx.globalAlpha = Math.min(1, k.t/50); ctx.fillText(k.txt, 18, y); y += 17; }
  ctx.globalAlpha = 1;

  if(G.mode === 'br') drawMinimap();

  if(!me.alive && !G.over){
    ctx.textAlign = 'center'; ctx.fillStyle = '#8f89ab'; ctx.font = '16px ui-monospace,monospace';
    ctx.fillText(me.respawn > 0 ? 'RESPAWNING ' + Math.ceil(me.respawn/60)
                                : 'SPECTATING', VW/2, VH - 40);
  }

  if(G.banner.t > 0){
    ctx.textAlign = 'center'; ctx.globalAlpha = Math.min(1, G.banner.t/40);
    ctx.font = 'bold 34px ui-monospace,monospace'; ctx.fillStyle = '#e8e4f5';
    ctx.fillText(G.banner.txt, VW/2, 110);
    if(G.banner.sub){ ctx.font = '15px ui-monospace,monospace'; ctx.fillStyle = '#8f89ab';
                      ctx.fillText(G.banner.sub, VW/2, 136); }
    ctx.globalAlpha = 1;
  }

  if(G.over){
    ctx.fillStyle = 'rgba(13,11,20,0.72)'; ctx.fillRect(0,0,VW,VH);
    ctx.textAlign = 'center'; ctx.fillStyle = '#e8e4f5';
    ctx.font = 'bold 40px ui-monospace,monospace'; ctx.fillText(G.over.txt, VW/2, VH/2 - 10);
    ctx.font = '16px ui-monospace,monospace'; ctx.fillStyle = '#8f89ab';
    ctx.fillText(NET.isHost || G.mode === 'solo' ? 'press R to run it back'
                                                 : 'waiting for the host', VW/2, VH/2 + 28);
  }
}

function drawMinimap(){
  const S = 130, mx = VW - S - 18, my = VH - S - 18;
  const k = S / Math.max(G.map.w, G.map.h);
  ctx.fillStyle = 'rgba(13,11,20,0.72)'; ctx.fillRect(mx, my, S, S);
  ctx.save();
  ctx.beginPath(); ctx.rect(mx, my, S, S); ctx.clip();   // or the ring spills across the screen
  if(G.ring){
    ctx.strokeStyle = '#ff5a9e'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(mx + G.ring.x*k, my + G.ring.y*k, G.ring.r*k, 0, Math.PI*2); ctx.stroke();
  }
  for(const f of fighters()){
    if(!f.alive) continue;
    ctx.fillStyle = f === G.me ? '#ffffff' : f.bot ? '#8f89ab' : f.col;
    ctx.fillRect(mx + f.x*k - 1.5, my + f.y*k - 1.5, 3, 3);
  }
  ctx.restore();
  ctx.strokeStyle = '#2b2740'; ctx.lineWidth = 1; ctx.strokeRect(mx+0.5, my+0.5, S-1, S-1);
}

/* ---------------------------------------------------------------- wire --- */
NET.on('p', (d, from) => {
  const p = G.peers.get(from); if(!p) return;
  p.tx = d.x; p.ty = d.y; p.aim = d.a; p.hp = d.h; p.gun = d.g;
  p.alive = !!d.l; p.kills = d.k; p.last = G.tick;
});
NET.on('f', (d, from) => {
  if(G.state !== 'play') return;
  const owner = d.b || from;
  const angs = [];
  const g = GUNS[d.g], spr = g.spr + (d.b ? 0.11 : 0);   // match the bot spread above
  for(let i=0;i<d.n;i++) angs.push(d.a + rnd(-spr, spr));
  spawnBullets(owner, d.x, d.y, angs, d.g);
  const f = byId(owner); if(f) f.flash = 5;
});
NET.on('h', d => {
  const t = byId(d.t); if(!t) return;
  if(t === G.me || (t.bot && NET.isHost)) takeHit(t, d.d, d.by);
  else { t.flash = 5; burst(t.x, t.y, '#ff7070', 6, 4); }
});
NET.on('k', d => {
  const v = byId(d.v), by = byId(d.by);
  if(v && v !== G.me){ v.alive = false; v.hp = 0; burst(v.x, v.y, v.col || '#fff', 26, 7); }
  // credit the killer even when the killer is ME — my own die() never runs for
  // someone else's death, so this message is the only place my kills go up.
  if(by && by !== v) by.kills++;
  feed((by ? by.name : '???') + '  ×  ' + (v ? v.name : '???'));
  checkOver();
});
NET.on('bots', d => {
  if(NET.isHost) return;
  for(const [id,x,y,a,hp,alive,kind,kills] of d){
    let b = G.bots.find(b => b.id === id);
    if(!b){
      const num = (parseInt(String(id).slice(1), 10) || 0) + 1;
      b = freshFighter(id, BOTKIND[kind].name + ' ' + num, '#fff');
      b.bot = true; b.x = b.tx = x; b.y = b.ty = y; G.bots.push(b);
    }
    b.tx = x; b.ty = y; b.aim = a; b.hp = hp; b.alive = !!alive; b.kind = kind; b.kills = kills;
  }
});
// non-hosts glide toward the host's ring instead of snapping to it every packet
NET.on('ring', d => {
  if(NET.isHost || !G.ring) return;
  G.ring.nx = d.x; G.ring.ny = d.y; G.ring.nr = d.r; G.ring.stage = d.s; G.ring.phase = 'sync';
});
NET.on('pick', d => { const dr = G.drops.find(x => x.i === d.i); if(dr) dr.gone = G.mode === 'br' ? 1e9 : 720; });
NET.on('end', d => { if(!G.over){ G.over = {txt:d.txt, who:d.who}; banner(d.txt, ''); } });

addEventListener('keydown', e => {
  if(e.code === 'KeyR' && G.over && (NET.isHost || G.mode === 'solo')){
    NET.send('start', {mode:G.mode, bots:G.bots.length});
    startMatch(G.mode, G.bots.length);
  }
});
NET.on('start', d => startMatch(d.mode, d.bots));

/* debug handle helper — fire one shot at a world point */
export function devFire(tx, ty){
  if(!G.me) return;
  G.me.aim = Math.atan2(ty - G.me.y, tx - G.me.x);
  G.me.cd = 0; shoot(G.me);
}

/* ---------------------------------------------------------------- loop --- */
export function run(){ (function loop(){ update(); draw(); requestAnimationFrame(loop); })(); }
