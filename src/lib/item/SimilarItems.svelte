<script lang="ts">
  // Itens parecidos (mesma família de arma, mesma parte e material, mesmo conjunto, matéria-prima ↔ refinado, mesmo
  // tipo), no mesmo tier e no encantamento mais próximo. Só navegação, sem consulta de preço: sai tudo do índice.
  import type { ItemsIndex } from '../../../shared/items';
  import { itemName, tierLabel } from '../../../shared/items';
  import type { Quality } from '../../../shared/types';
  import { hasQuality, similarGroups, type SimilarGroup } from '../../../shared/variants';
  import { WEAPON_LABEL_ES, WEAPON_LABEL_PT } from '../../../shared/weapons';
  import { tx } from '../i18n/index.svelte';
  import { go } from '../router';
  import ItemIcon from '../ui/ItemIcon.svelte';
  import { itemHref } from './itemLink';

  let { id, quality, index }: { id: string; quality: Quality; index: ItemsIndex | null } = $props();

  /** Itens por grupo antes do "Mostrar todos". */
  const SHOW = 12;

  const groups = $derived(index ? similarGroups(index, id) : []);
  let open = $state<Record<string, boolean>>({});
  $effect(() => {
    id;
    open = {};
  });

  const SLOT: Record<string, [string, string]> = { HEAD: ['cabeça', 'cabeza'], ARMOR: ['peito', 'pecho'], SHOES: ['pés', 'pies'] };
  const MAT: Record<string, [string, string]> = { PLATE: ['placa', 'placa'], LEATHER: ['couro', 'cuero'], CLOTH: ['tecido', 'tela'] };
  const TYPE: Record<string, [string, string]> = {
    OFF: ['Mão secundária', 'Mano secundaria'], CAPE: ['Capas', 'Capas'], BAG: ['Bolsas', 'Bolsas'],
    BACKPACK: ['Mochilas de coleta', 'Mochilas de recolección'], MOUNT: ['Montarias', 'Monturas'], POTION: ['Poções', 'Pociones'],
    MEAL: ['Comidas', 'Comidas'], FISH: ['Peixes', 'Peces'], FURNITUREITEM: ['Móveis', 'Muebles'], JOURNAL: ['Diários', 'Diarios'],
    SKILLBOOK: ['Tomos', 'Tomos'], LABOURER: ['Contratos de trabalhador', 'Contratos de trabajador'],
  };
  const pick = (pair: [string, string] | undefined, fallback: string) => (pair ? tx(pair[0], pair[1]) : fallback);

  function title(g: SimilarGroup): string {
    switch (g.kind) {
      case 'weapon':
        return g.family === 'tool'
          ? tx('Outras ferramentas de coleta', 'Otras herramientas de recolección')
          : tx(`Mesma família: ${WEAPON_LABEL_PT[g.family!]}`, `Misma familia: ${WEAPON_LABEL_ES[g.family!]}`);
      case 'armorPiece': {
        const [slot, mat] = g.key.split('/');
        const s = pick(SLOT[slot], slot.toLowerCase());
        if (mat === 'GATHERER') return tx(`Coleta: outras peças de ${s}`, `Recolección: otras piezas de ${s}`);
        const m = pick(MAT[mat], mat.toLowerCase());
        return tx(`Outras peças de ${s} em ${m}`, `Otras piezas de ${s} de ${m}`);
      }
      case 'armorSet':
        return tx('Mesmo conjunto, outras partes', 'Mismo conjunto, otras partes');
      case 'raw':
        return tx('Matéria-prima', 'Materia prima');
      case 'refined':
        return tx('Refinado', 'Refinado');
      case 'resources':
        return g.key === 'refined' ? tx('Outros refinados', 'Otros refinados') : tx('Outros recursos brutos', 'Otros recursos en bruto');
      case 'sameType':
        if (g.key === 'CAPE' && g.items[0]?.id.endsWith('_BP')) return tx('Ornamentos de capa', 'Insignias de capa');
        return tx(`Do mesmo tipo: ${pick(TYPE[g.key], '')}`, `Del mismo tipo: ${pick(TYPE[g.key], '')}`).replace(/: $/, '');
    }
  }
</script>

{#if groups.length}
  <section class="similar" aria-labelledby="similar-h">
    <h2 id="similar-h">{tx('Itens parecidos', 'Objetos parecidos')}</h2>
    {#each groups as g (g.kind + g.key)}
      {@const k = g.kind + g.key}
      {@const list = open[k] ? g.items : g.items.slice(0, SHOW)}
      <h3>{title(g)}</h3>
      <div class="chips sim-chips">
        {#each list as v (v.id)}
          <a class="chip" href={itemHref(v.id, quality)} onclick={go}>
            <ItemIcon id={v.id} quality={hasQuality(v.id) ? quality : 1} size={36} />
            <span class="chip-name">{index ? itemName(index, v.id) : v.id}</span>
            {#if v.tier}<span class="tag">{tierLabel(v.tier, v.ench)}</span>{/if}
          </a>
        {/each}
      </div>
      {#if g.items.length > SHOW}
        <p class="small" style="margin:8px 0 0">
          <button type="button" class="linkbtn" aria-expanded={!!open[k]} onclick={() => (open = { ...open, [k]: !open[k] })}>
            {open[k] ? tx('Mostrar menos', 'Mostrar menos') : tx(`Mostrar todos (${g.items.length})`, `Mostrar todos (${g.items.length})`)}
          </button>
        </p>
      {/if}
    {/each}
  </section>
{/if}

<style>
  .similar { margin-top: 28px; }
  .similar h3 { font-size: 15px; margin: 16px 0 8px; }
  /* nomes longos ("Espada Larga do Grão-mestre"): cartão mais largo que o .chips global (160 px) */
  .sim-chips { grid-template-columns: repeat(auto-fill, minmax(min(230px, 100%), 1fr)); }
</style>
