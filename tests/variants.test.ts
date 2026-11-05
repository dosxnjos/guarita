// Variações (tier/encantamento), "mesmo poder" e itens parecidos da tela do item, com o índice real.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ItemsIndex } from '../shared/items';
import type { PriceRow } from '../shared/types';
import {
  SEEN_MAX_MIN, cheapestSeen, equivalents, findVariant, hasItemPower, hasQuality, itemBase, pickVariant, similarGroups,
  variantsOf,
} from '../shared/variants';
import { api } from '../src/lib/api';

const NODE_FS = 'node:fs';
const { readFileSync } = (await import(/* @vite-ignore */ NODE_FS)) as { readFileSync(p: URL, enc: 'utf8'): string };
const index = JSON.parse(readFileSync(new URL('../public/data/items-index.json', import.meta.url), 'utf8')) as ItemsIndex;
const ids = (list: { id: string }[]) => list.map((v) => v.id);

describe('itemBase', () => {
  it('tira tier, encantamento e o nível dos recursos encantados', () => {
    expect(itemBase('T6_2H_CLAYMORE@2')).toBe('2H_CLAYMORE');
    expect(itemBase('T4_PLANKS_LEVEL1@1')).toBe('PLANKS');
    expect(itemBase('t4_bag')).toBe('BAG');
  });
  it('"_LEVEL" sem "@" é parte do nome (itens diferentes, não encantamentos)', () => {
    expect(itemBase('T1_ALCHEMY_EXTRACT_LEVEL2')).toBe('ALCHEMY_EXTRACT_LEVEL2');
  });
});

describe('variantsOf', () => {
  it('espada: T1–T3 sem encantamento e T4–T8 com .0 a .4 (28 variações)', () => {
    const v = variantsOf(index, 'T4_MAIN_SWORD@2');
    expect(v).toHaveLength(28);
    expect(v[0]).toEqual({ id: 'T1_MAIN_SWORD', tier: 1, ench: 0 });
    expect(v.at(-1)).toEqual({ id: 'T8_MAIN_SWORD@4', tier: 8, ench: 4 });
  });
  it('recurso encantado entra pelo id com _LEVEL (T4_PLANKS_LEVEL1@1, nunca T4_PLANKS@1)', () => {
    const v = ids(variantsOf(index, 'T4_PLANKS'));
    expect(v).toContain('T4_PLANKS_LEVEL1@1');
    expect(v).toContain('T4_PLANKS_LEVEL4@4');
    expect(v).not.toContain('T4_PLANKS@1');
  });
  it('montaria não tem encantamento', () => {
    expect(variantsOf(index, 'T5_MOUNT_HORSE').every((x) => x.ench === 0)).toBe(true);
  });
  it('item fora do índice: vazio', () => {
    expect(variantsOf(index, 'T4_NAO_EXISTE')).toEqual([]);
  });
  it('todo item do índice está na própria lista de variações (nenhum some na deduplicação)', () => {
    const lost = index.items.filter((t) => !variantsOf(index, t[0]).some((v) => v.id === t[0])).map((t) => t[0]);
    expect(lost).toEqual([]);
  });
  it('monta o mapa uma vez só (rápido na segunda chamada)', () => {
    variantsOf(index, 'T4_BAG');
    const t0 = performance.now();
    for (let i = 0; i < 200; i++) similarGroups(index, 'T6_2H_CLAYMORE@2');
    expect((performance.now() - t0) / 200).toBeLessThan(5);
  });
});

describe('pickVariant', () => {
  const v = variantsOf(index, 'T4_MAIN_SWORD');
  it('exato, ou o mesmo tier com o encantamento mais próximo', () => {
    expect(pickVariant(v, 6, 2)?.id).toBe('T6_MAIN_SWORD@2');
    expect(pickVariant(v, 3, 2)?.id).toBe('T3_MAIN_SWORD');
    expect(pickVariant(v, 9, 0)).toBeUndefined();
  });
  it('poção: encantamento acima do que existe cai no maior abaixo', () => {
    expect(pickVariant(variantsOf(index, 'T4_POTION_HEAL'), 4, 4)?.id).toBe('T4_POTION_HEAL@3');
  });
});

describe('qualidade e poder de item', () => {
  it('qualidade só em equipamento e montaria (sondagem do AODP de 05/11/2026)', () => {
    for (const id of ['T4_BAG', 'T4_CAPE', 'T4_CAPEITEM_FW_THETFORD', 'T4_MOUNT_HORSE', 'T6_2H_CLAYMORE@2', 'T5_OFF_SHIELD',
      'T4_ARMOR_GATHERER_WOOD', 'T4_SHOES_LEATHER_SET1', 'T4_BACKPACK_GATHERER_WOOD', 'T4_2H_TOOL_FISHINGROD',
      'T4_2H_TOOL_FISHINGROD_AVALON']) {
      expect(hasQuality(id), id).toBe(true);
    }
    for (const id of ['T4_PLANKS', 'T4_PLANKS_LEVEL1@1', 'T4_POTION_HEAL', 'T4_MEAL_STEW', 'T6_FURNITUREITEM_BED',
      'T4_SKILLBOOK_GATHER_WOOD', 'T4_CAPEITEM_FW_THETFORD_BP', 'T4_MOUNTUPGRADE_HORSE_ARMOR', 'T4_2H_TOOL_PICK',
      'T5_2H_TOOL_AXE_AVALON', 'T6_2H_TOOL_SICKLE']) {
      expect(hasQuality(id), id).toBe(false);
    }
  });
  it('poder de item: equipamento sim; montaria, ferramenta e recurso não', () => {
    expect(hasItemPower('T6_2H_CLAYMORE@2')).toBe(true);
    expect(hasItemPower('T4_BAG@1')).toBe(true);
    expect(hasItemPower('T4_MOUNT_HORSE')).toBe(false);
    expect(hasItemPower('T4_2H_TOOL_PICK@1')).toBe(false);
    expect(hasItemPower('T4_PLANKS_LEVEL4@4')).toBe(false);
  });
});

describe('equivalents', () => {
  it('4.4 = 5.3 = 6.2 = 7.1 = 8.0, do menor tier ao maior', () => {
    expect(ids(equivalents(variantsOf(index, 'T4_MAIN_SWORD@4'), 'T4_MAIN_SWORD@4')))
      .toEqual(['T4_MAIN_SWORD@4', 'T5_MAIN_SWORD@3', 'T6_MAIN_SWORD@2', 'T7_MAIN_SWORD@1', 'T8_MAIN_SWORD']);
  });
  it('T5.0 sem T6 abaixo: só 4.1 e 5.0', () => {
    expect(ids(equivalents(variantsOf(index, 'T5_2H_BOW'), 'T5_2H_BOW'))).toEqual(['T4_2H_BOW@1', 'T5_2H_BOW']);
  });
  it('recurso e montaria: nada', () => {
    expect(equivalents(variantsOf(index, 'T5_PLANKS'), 'T5_PLANKS')).toEqual([]);
    expect(equivalents(variantsOf(index, 'T6_MOUNT_HORSE'), 'T6_MOUNT_HORSE')).toEqual([]);
  });
  it('id que não está na lista: nada', () => {
    expect(equivalents(variantsOf(index, 'T4_MAIN_SWORD'), 'T4_NAO_EXISTE')).toEqual([]);
    expect(findVariant(variantsOf(index, 'T4_MAIN_SWORD'), 't4_main_sword@1')?.id).toBe('T4_MAIN_SWORD@1');
  });
});

describe('similarGroups', () => {
  const group = (id: string, kind: string) => similarGroups(index, id).find((g) => g.kind === kind);

  it('arma: as outras espadas no mesmo tier.encantamento, comum antes de artefato', () => {
    const g = group('T6_2H_CLAYMORE@2', 'weapon')!;
    expect(g.family).toBe('sword');
    expect(ids(g.items)).toEqual(expect.arrayContaining(['T6_MAIN_SWORD@2', 'T6_2H_DUALSWORD@2', 'T6_2H_CLAYMORE_AVALON@2']));
    expect(ids(g.items)).not.toContain('T6_2H_CLAYMORE@2');
    expect(ids(g.items)[0]).toBe('T6_MAIN_SWORD@2');
    for (const v of g.items) expect(index.items.some((t) => t[0] === v.id), v.id).toBe(true);
  });
  it('arma T3: as outras espadas começam no T4, então não há grupo (nunca um link para outro tier)', () => {
    expect(group('T3_MAIN_SWORD', 'weapon')).toBeUndefined();
    expect(ids(group('T3_2H_TOOL_PICK', 'weapon')!.items)).toEqual(expect.arrayContaining(['T3_2H_TOOL_AXE', 'T3_2H_TOOL_SICKLE']));
  });
  it('armadura: mesma parte e material, e o mesmo conjunto nas outras partes', () => {
    const piece = ids(group('T5_HEAD_PLATE_SET1@1', 'armorPiece')!.items);
    expect(piece).toEqual(expect.arrayContaining(['T5_HEAD_PLATE_SET2@1', 'T5_HEAD_PLATE_KEEPER@1']));
    expect(piece.slice(0, 2)).toEqual(['T5_HEAD_PLATE_SET2@1', 'T5_HEAD_PLATE_SET3@1']);
    expect(ids(group('T5_HEAD_PLATE_SET1@1', 'armorSet')!.items)).toEqual(['T5_ARMOR_PLATE_SET1@1', 'T5_SHOES_PLATE_SET1@1']);
  });
  it('conjunto de coleta inclui a mochila, e a mochila volta para o conjunto', () => {
    expect(ids(group('T4_HEAD_GATHERER_WOOD', 'armorSet')!.items)).toContain('T4_BACKPACK_GATHERER_WOOD');
    expect(ids(group('T4_BACKPACK_GATHERER_ORE', 'armorSet')!.items))
      .toEqual(['T4_HEAD_GATHERER_ORE', 'T4_ARMOR_GATHERER_ORE', 'T4_SHOES_GATHERER_ORE']);
    expect(group('T4_BACKPACK_GATHERER_ORE', 'sameType')!.items.length).toBeGreaterThan(0);
  });
  it('item sem nome na língua do índice (Dragonknight, T8_*_PLATE_PROTOTYPE) não entra nos parecidos', () => {
    for (const g of similarGroups(index, 'T8_HEAD_PLATE_SET1')) {
      expect(g.items.some((v) => v.id.includes('PROTOTYPE')), g.kind).toBe(false);
    }
  });
  it('recurso: refinado ↔ matéria-prima, no mesmo encantamento', () => {
    expect(ids(group('T4_PLANKS_LEVEL1@1', 'raw')!.items)).toEqual(['T4_WOOD_LEVEL1@1']);
    expect(ids(group('T4_WOOD', 'refined')!.items)).toEqual(['T4_PLANKS']);
    expect(ids(group('T5_ORE', 'resources')!.items)).toEqual(expect.arrayContaining(['T5_WOOD', 'T5_FIBER', 'T5_HIDE', 'T5_ROCK']));
  });
  it('mesmo tipo: capas sem brasões, brasões sem capas', () => {
    const capes = ids(group('T4_CAPEITEM_FW_THETFORD', 'sameType')!.items);
    expect(capes).toEqual(expect.arrayContaining(['T4_CAPE', 'T4_CAPEITEM_FW_MARTLOCK']));
    expect(capes.some((c) => c.endsWith('_BP'))).toBe(false);
    const crests = ids(group('T4_CAPEITEM_FW_THETFORD_BP', 'sameType')!.items);
    expect(crests.length).toBeGreaterThan(0);
    expect(crests.every((c) => c.endsWith('_BP'))).toBe(true);
  });
  it('prefixo gigante (skins) e item fora do índice: nenhum grupo', () => {
    const skin = index.items.find((t) => t[0].startsWith('UNIQUE_'))![0];
    expect(similarGroups(index, skin)).toEqual([]);
    expect(similarGroups(index, 'T4_NAO_EXISTE')).toEqual([]);
  });
});

describe('cheapestSeen', () => {
  const now = Date.parse('2026-11-05T12:00:00Z');
  const at = (minAgo: number) => new Date(now - minAgo * 60_000).toISOString();
  const row = (id: string, city: PriceRow['city'], sellMin: number | null, minAgo: number, quality: PriceRow['quality'] = 1): PriceRow =>
    ({ id, city, quality, sellMin, sellMinAt: sellMin ? at(minAgo) : null, buyMax: null, buyMaxAt: null });

  it('menor venda entre as cidades, sem Black Market, sem preço velho e na qualidade pedida', () => {
    const rows = [
      row('T4_BAG@1', 'Lymhurst', 900, 30),
      row('T4_BAG@1', 'Martlock', 800, 10),
      row('T4_BAG@1', 'Black Market', 100, 1),
      row('T4_BAG@1', 'Thetford', 500, SEEN_MAX_MIN + 1),
      row('T4_BAG@1', 'Caerleon', 400, 5, 2),
      row('T5_BAG', 'Caerleon', null, 0),
    ];
    expect(cheapestSeen(rows, ['T4_BAG@1', 'T5_BAG'], 1, now)).toEqual([
      { id: 'T4_BAG@1', price: 800, city: 'Martlock', ageMin: 10 },
      { id: 'T5_BAG', price: null, city: null, ageMin: null },
    ]);
  });
});

describe('api.prices', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('uma consulta só para vários ids, com a qualidade', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (u: string) => {
      calls.push(u);
      return new Response(JSON.stringify({ fetchedAt: '2026-11-05T12:00:00Z', rows: [] }), { status: 200 });
    }));
    await api.prices(['T4_BAG@1', 'T5_BAG'], 3);
    expect(calls).toEqual(['/api/prices?ids=T4_BAG%401,T5_BAG&q=3']);
  });
});
