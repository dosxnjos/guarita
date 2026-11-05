// Variações de um item (tier e encantamento), "mesmo poder" e itens parecidos, a partir do índice de itens.
// Usado pela tela do item (src/routes/Item.svelte). Tudo puro e sem rede; o índice é o de shared/items.ts.
//
// Base do id: o que sobra sem o tier ("T4_"), o encantamento ("@2") e o sufixo de nível que só os recursos
// encantados têm ("_LEVEL2" antes do "@2": T4_PLANKS_LEVEL2@2). O sufixo só sai quando vem antes do "@": existem
// itens diferentes chamados T1_ALCHEMY_EXTRACT_LEVEL1/2/3, sem "@", que não são encantamentos uns dos outros.
import type { ItemsIndex } from './items';
import type { City, PriceRow, Quality } from './types';
import { minutesSince } from './market';
import { weaponFamily, weaponFamilyRank, type WeaponFamily } from './weapons';

export interface Variant {
  id: string;
  tier: number;
  ench: number;
}

/** Base do id, em maiúsculas: T4_PLANKS_LEVEL1@1 → "PLANKS"; T6_2H_CLAYMORE@2 → "2H_CLAYMORE". */
export function itemBase(id: string): string {
  return id.trim().toUpperCase().replace(/^T\d+_/, '').replace(/(_LEVEL\d+)?@\d+$/, '');
}

const BASES = new WeakMap<ItemsIndex, Map<string, Variant[]>>();
/** Bases sem nome na língua do índice (ex.: T8_*_PLATE_PROTOTYPE, "Dragonknight", só com nome em inglês e sem mercado). */
const UNNAMED = new WeakMap<ItemsIndex, Set<string>>();

/** Mapa base → variações (tier e encantamento crescentes), montado uma vez por objeto de índice. */
function basesOf(index: ItemsIndex): Map<string, Variant[]> {
  let m = BASES.get(index);
  if (m) return m;
  m = new Map();
  const named = new Set<string>();
  for (const t of index.items) {
    const base = itemBase(t[0]);
    if (t[1]) named.add(base);
    let list = m.get(base);
    if (!list) m.set(base, (list = []));
    // Duas tuplas com o mesmo tier.encantamento na mesma base: fica a primeira (o seletor mostraria dois botões iguais).
    if (!list.some((v) => v.tier === t[3] && v.ench === t[4])) list.push({ id: t[0], tier: t[3], ench: t[4] });
  }
  for (const list of m.values()) list.sort((a, b) => a.tier - b.tier || a.ench - b.ench);
  BASES.set(index, m);
  UNNAMED.set(index, new Set([...m.keys()].filter((b) => !named.has(b))));
  return m;
}

/** Todas as variações do item (ele incluído), por tier e encantamento; vazio se a base não está no índice. */
export function variantsOf(index: ItemsIndex, id: string): Variant[] {
  return basesOf(index).get(itemBase(id)) ?? [];
}

/** A variação do id na lista (aceita minúsculas). */
export function findVariant(variants: Variant[], id: string): Variant | undefined {
  const up = id.trim().toUpperCase();
  return variants.find((v) => v.id.toUpperCase() === up);
}

/**
 * A variação com esse tier e encantamento; sem ela, o mesmo tier com o encantamento mais próximo (de preferência o
 * de baixo). Sem o tier, `undefined`.
 */
export function pickVariant(variants: Variant[], tier: number, ench: number): Variant | undefined {
  const same = variants.filter((v) => v.tier === tier);
  if (!same.length) return undefined;
  return same.find((v) => v.ench === ench)
    ?? [...same].filter((v) => v.ench < ench).sort((a, b) => b.ench - a.ench)[0]
    ?? [...same].sort((a, b) => a.ench - b.ench)[0];
}

// ---------- qualidade e poder de item ----------

// Conferido no AODP em 05/11/2026 (/prices com qualities=1..5): recurso, poção, comida, móvel, tomo, brasão de capa
// (…_BP) e ferramenta de coleta (picareta, machado, foice, faca, martelo, rastreio, inclusive _AVALON) só têm Normal;
// arma, armadura, off-hand, capa, bolsa, mochila de coleta, montaria e vara de pesca têm qualidade.
// Lista do que MOSTRA qualidade: na dúvida, mostrar (esconder errado tira a escolha do jogador).
const QUALITY_RE = /^(MAIN|2H|OFF|HEAD|ARMOR|SHOES|CAPE|CAPEITEM|BAG|BACKPACK|MOUNT)(_|$)/;

/** O item tem qualidade (Normal a Obra-prima) no jogo. */
export function hasQuality(id: string): boolean {
  const base = itemBase(id);
  return QUALITY_RE.test(base) && !/_BP$/.test(base) && !/^2H_TOOL_(?!FISHINGROD)/.test(base);
}

const POWER_RE = /^(MAIN|2H|OFF|HEAD|ARMOR|SHOES|CAPE|CAPEITEM|BAG|BACKPACK)(_|$)/;

/**
 * Equipamento em que tier + encantamento dá o poder base do item (4.4 = 5.3 = 6.2 = 7.1 = 8.0). Fora: montaria (não
 * tem encantamento), ferramenta de coleta (o encantamento muda a coleta, não o poder) e recurso (encantamento é
 * raridade: tábua 4.1 não vira 5.0).
 */
export function hasItemPower(id: string): boolean {
  const base = itemBase(id);
  return POWER_RE.test(base) && !/_BP$/.test(base) && !/^2H_TOOL_/.test(base);
}

/** Variações com o mesmo tier + encantamento do item (ele incluído), do tier menor ao maior; vazio se não há outra. */
export function equivalents(variants: Variant[], id: string): Variant[] {
  if (!hasItemPower(id)) return [];
  const cur = findVariant(variants, id);
  if (!cur || !cur.tier) return [];
  const power = cur.tier + cur.ench;
  const list = variants.filter((v) => v.tier + v.ench === power);
  return list.length >= 2 ? list : [];
}

// ---------- itens parecidos ----------

export type SimilarKind =
  | 'weapon' // mesma família de arma (todas as espadas)
  | 'armorPiece' // mesma parte do corpo e material (outros elmos de placa)
  | 'armorSet' // mesmo conjunto em outra parte (elmo, peitoral e botas do mesmo nome)
  | 'raw' // matéria-prima do refinado
  | 'refined' // refinado da matéria-prima
  | 'resources' // outros recursos do mesmo tipo (brutos ou refinados)
  | 'sameType'; // mesmo prefixo de id (capas, bolsas, montarias, poções, comidas…)

export interface SimilarGroup {
  kind: SimilarKind;
  /** weapon: família; armorPiece: "HEAD/PLATE"; armorSet: "PLATE_SET1"; sameType: prefixo (OFF, CAPE, MOUNT…). */
  key: string;
  family?: WeaponFamily;
  /** Uma variação por base parecida, no tier do item e no encantamento mais próximo. */
  items: Variant[];
}

const RAW_TO_REFINED: Record<string, string> = { WOOD: 'PLANKS', ORE: 'METALBAR', FIBER: 'CLOTH', HIDE: 'LEATHER', ROCK: 'STONEBLOCK' };
const REFINED_TO_RAW: Record<string, string> = Object.fromEntries(Object.entries(RAW_TO_REFINED).map(([a, b]) => [b, a]));
const ARMOR_RE = /^(HEAD|ARMOR|SHOES)_([A-Z]+)_(.+)$/;
const SLOTS = ['HEAD', 'ARMOR', 'SHOES'] as const;
/** Prefixos grandes demais ou sem sentido como "parecidos" (skins, artefatos, sacolas de loot, plantação…). */
const MAX_SAME_TYPE = 60;
/** Prefixos que já têm grupo próprio. */
const OWN_GROUP = new Set(['MAIN', '2H', 'HEAD', 'ARMOR', 'SHOES']);

function prefixOf(base: string): string {
  const p = base.split('_')[0];
  return p === 'CAPEITEM' ? 'CAPE' : p;
}

/**
 * Grupos de itens parecidos com o item, cada um com uma variação por base no mesmo tier (encantamento mais próximo).
 * Bases sem o tier do item ficam de fora (artefato que começa no T4 não entra no grupo de um T3). O próprio item
 * nunca entra; grupo vazio não volta.
 */
export function similarGroups(index: ItemsIndex, id: string): SimilarGroup[] {
  const bases = basesOf(index);
  const unnamed = UNNAMED.get(index)!;
  const base = itemBase(id);
  const self = bases.get(base);
  const cur = self && findVariant(self, id);
  if (!cur) return [];
  const pick = (b: string): Variant | undefined => {
    const list = bases.get(b);
    return list && pickVariant(list, cur.tier, cur.ench);
  };
  const collect = (list: string[]): Variant[] => {
    const out: Variant[] = [];
    for (const b of list) {
      // Sem nome na língua do site: chip em inglês para um item sem mercado (Dragonknight); fica de fora.
      if (b === base || unnamed.has(b)) continue;
      const v = pick(b);
      if (v) out.push(v);
    }
    return out;
  };
  const groups: SimilarGroup[] = [];
  const add = (g: Omit<SimilarGroup, 'items'>, list: string[]) => {
    const items = collect(list);
    if (items.length) groups.push({ ...g, items });
  };
  const all = [...bases.keys()];

  if (/^(MAIN|2H)_/.test(base)) {
    const fam = weaponFamily(base);
    if (fam !== 'other') {
      const list = all.filter((b) => /^(MAIN|2H)_/.test(b) && weaponFamily(b) === fam);
      list.sort((a, b) => weaponFamilyRank(a) - weaponFamilyRank(b) || a.localeCompare(b));
      add({ kind: 'weapon', key: fam, family: fam }, list);
    }
    return groups;
  }

  const am = ARMOR_RE.exec(base);
  if (am) {
    const [, slot, mat, rest] = am;
    // Conjuntos comuns (SET1–SET3) antes dos artefatos, como na loja do jogo.
    const common = (b: string) => (/_SET\d+$/.test(b) ? 0 : 1);
    add({ kind: 'armorPiece', key: `${slot}/${mat}` },
      all.filter((b) => b.startsWith(`${slot}_${mat}_`)).sort((a, b) => common(a) - common(b) || a.localeCompare(b)));
    const set = SLOTS.filter((s) => s !== slot).map((s) => `${s}_${mat}_${rest}`);
    // Conjunto de coleta também tem mochila (BACKPACK_GATHERER_WOOD).
    if (mat === 'GATHERER') set.push(`BACKPACK_GATHERER_${rest}`);
    add({ kind: 'armorSet', key: `${mat}_${rest}` }, set);
    return groups;
  }

  // Mochila de coleta: o resto do conjunto (chapéu, traje e botas do mesmo recurso) e, abaixo, as outras mochilas.
  const pack = /^BACKPACK_GATHERER_(.+)$/.exec(base);
  if (pack) add({ kind: 'armorSet', key: `GATHERER_${pack[1]}` }, SLOTS.map((s) => `${s}_GATHERER_${pack[1]}`));

  if (RAW_TO_REFINED[base] || REFINED_TO_RAW[base]) {
    const refined = !!REFINED_TO_RAW[base];
    add({ kind: refined ? 'raw' : 'refined', key: base }, [refined ? REFINED_TO_RAW[base] : RAW_TO_REFINED[base]]);
    add({ kind: 'resources', key: refined ? 'refined' : 'raw' }, Object.keys(refined ? REFINED_TO_RAW : RAW_TO_REFINED));
    return groups;
  }

  const prefix = prefixOf(base);
  if (!OWN_GROUP.has(prefix)) {
    // Brasão de capa (…_BP) é material de criação, não capa: brasão só com brasão, capa só com capa.
    const bp = /_BP$/.test(base);
    const list = all.filter((b) => prefixOf(b) === prefix && /_BP$/.test(b) === bp);
    if (list.length <= MAX_SAME_TYPE) add({ kind: 'sameType', key: prefix }, list.sort());
  }
  return groups;
}

// ---------- preço das variações equivalentes ----------

/** Preço mais velho que isso não conta como "visto" (o /prices ainda devolve ordens de dias atrás). */
export const SEEN_MAX_MIN = 24 * 60;

export interface SeenPrice {
  id: string;
  /** Menor preço de venda visto nas cidades (sem o Black Market, que só compra); null sem preço recente. */
  price: number | null;
  city: City | null;
  ageMin: number | null;
}

/** Para cada id, o menor `sellMin` visto há até `SEEN_MAX_MIN` minutos, na qualidade pedida. `now` em ms. */
export function cheapestSeen(rows: PriceRow[], ids: string[], quality: Quality, now = Date.now()): SeenPrice[] {
  return ids.map((id) => {
    const up = id.toUpperCase();
    let best: SeenPrice = { id, price: null, city: null, ageMin: null };
    for (const r of rows) {
      if (r.id.toUpperCase() !== up || r.quality !== quality || r.city === 'Black Market' || !r.sellMin) continue;
      const age = minutesSince(r.sellMinAt, now);
      if (age === null || age > SEEN_MAX_MIN) continue;
      if (best.price === null || r.sellMin < best.price) best = { id, price: r.sellMin, city: r.city, ageMin: age };
    }
    return best;
  });
}
