// node tools/ai_cast.mjs - writes art/cast.json: for every famous general (and the shipwrecked family), the
// appearance tags the AI painter uses (C:\LongmenTactics\tools\ai_cast.py), made from the general's own look and gear,
// so the painting matches what the game already says they wear. A leading '!' on the face marks someone who must not
// be painted pretty (burly, old, gaunt or bearded).
import fs from 'fs';
import { GENERALS, GEN_LIST, FAMOUS_COUNT } from '../js/generals.js';

const COL = { sky: 'light blue', forest: 'dark green', tan: 'beige', slate: 'slate grey', leather: 'brown leather', bluegray: 'blue-grey',
  gray: 'grey', ash_brown: 'ash brown', lavender: 'lavender', charcoal: 'charcoal' };
const col = (c) => (c ? COL[c] || c : '');
const BODY = { m: '1boy, man', u: '1boy, muscular man, burly', f: '1girl, woman', child: '1boy, child' };
const HEAD = { plump: 'chubby', old: 'old', gaunt: 'thin, gaunt face', c: 'child' };
const SKIN = { amber: 'tan skin', bronze: 'dark tan skin', olive: 'olive skin', brown: 'dark skin' };
const HAIR = { topknot_s: 'topknot', topknot: 'topknot', high_pony: 'high ponytail', long_tied: 'long hair tied back', parted: 'short parted hair',
  spiked: 'spiked hair', buzz: 'buzz cut', balding: 'balding', messy: 'messy hair', ponytail: 'ponytail', bedhead: 'messy short hair',
  bangs_bun: 'hair bun, bangs', princess: 'long hair, hime cut', ctwin: 'twin tails', long_messy: 'long messy hair', unkempt: 'unkempt hair',
  long: 'long hair', xlong: 'very long hair' };
const BEARD = { b_trimmed: 'short beard', b_medium: 'beard', b_stubble: 'stubble', b_beard: 'full beard', b_winter: 'long white beard',
  m_walrus: 'walrus mustache', m_handlebar: 'handlebar mustache', m_chevron: 'thin mustache', m_mustache: 'mustache',
  m_horseshoe: 'horseshoe mustache', m_french: 'curled mustache', m_bigstache: 'big mustache' };
const TOP = { kimono: 'hanfu robe', robe: 'long robe', sleeveless: 'sleeveless top, bare arms', tunic: 'tunic', cshirt: 'shirt' };
const ARMOUR = { leather: 'leather armor', zhajia: 'lamellar armor', yulin: 'scale armor', chain: 'chainmail', mingguang: 'bright mirror armor',
  goldarmour: 'golden armor', beastarmour: 'beast skin armor', rattan: 'rattan armor', waterarmour: 'light armor' };
const HELM = { ironhelm: 'iron helmet', plumehelm: 'plumed helmet', headband: 'headband', lunjin: 'scholar cap', kettlehelm: 'round iron helmet',
  lionhelm: 'lion helmet', phoenixhelm: 'phoenix helmet', zijinguan: 'golden hair crown' };
const HAT = { hb_thick: 'headband', hb_bandana: 'bandana', hb_crown: 'crown', hx_plume: 'feather plume', hb_hood: 'hood' };
const WEAPON = { ironsword: 'sword', steelsword: 'sword', yitian: 'sword', qixing: 'sword', guding: 'saber', shuangji: 'twin halberds',
  shortbow: 'bow', longbow: 'longbow', irontaibow: 'great bow', fan: 'folding fan', craneFan: 'feather fan', longspear: 'spear', ironspear: 'spear',
  longdan: 'spear', hutou: 'spear', ironji: 'halberd', fangtian: 'halberd', mace: 'mace', kaishan: 'large axe', woodaxe: 'axe', xuanhua: 'large axe',
  dianggang: 'trident spear', trident: 'trident', bamboostaff: 'staff', starstaff: 'staff', wrench: 'wrench', yanyue: 'guandao', qinglong: 'guandao' };

function tags(g) {
  const L = Object.fromEntries(g.lookStr.split(/\s+/).filter(Boolean).map((kv) => kv.split('=')));
  const old = L.hd === 'old' || /white|gray/.test(L.hc || '');
  const out = [];
  out.push(BODY[L.b] || BODY.m);
  if (old) out.push(L.b === 'f' ? 'old woman' : 'old man');
  if (HEAD[L.hd] && L.hd !== 'old') out.push(HEAD[L.hd]);
  if (SKIN[L.s]) out.push(SKIN[L.s]);
  const hc = (L.hc || 'black').replace('lpcr:', '');
  if (HAIR[L.h]) out.push(`${col(hc)} hair, ${HAIR[L.h]}`); else out.push(`${col(hc)} hair`);
  if (BEARD[L.bd]) out.push(BEARD[L.bd]);
  if (L.g === 'patch') out.push('eyepatch');
  out.push(`${col(L.tc)} ${TOP[L.t] || 'robe'}`.trim());
  if (ARMOUR[g.gear.armour]) out.push(ARMOUR[g.gear.armour]);
  if (HELM[g.gear.helm]) out.push(HELM[g.gear.helm]);
  else if (HAT[L.hat]) out.push(`${col(L.hatc)} ${HAT[L.hat]}`.trim());
  if (WEAPON[g.gear.weapon]) out.push(WEAPON[g.gear.weapon]);
  out.push('three kingdoms');
  const plain = L.b === 'u' || old || L.hd === 'gaunt' || L.hd === 'plump' || !!BEARD[L.bd];
  const face = [g.str >= 88 ? 'fierce eyes' : g.int >= 88 ? 'shrewd eyes' : g.lead >= 88 ? 'steady gaze' : '', L.b === 'f' ? 'closed mouth' : ''].filter(Boolean).join(', ');
  return { name: g.zh, tags: out.join(', '), face: (plain ? '!' : '') + face };
}

const cast = {};
for (const g of GEN_LIST.slice(0, FAMOUS_COUNT)) cast[g.id] = tags(g);
fs.mkdirSync(new URL('../art/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../art/cast.json', import.meta.url), JSON.stringify(cast, null, 1));
console.log(Object.keys(cast).length, 'generals');
