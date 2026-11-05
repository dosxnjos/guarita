<script lang="ts">
  // Troca de tier e de encantamento do item (só o que existe no índice). Cada opção é um link para a outra variação:
  // entra no histórico (voltar funciona) e leva a qualidade escolhida. A opção atual não é link (clicar nela empilharia
  // a mesma página no histórico).
  // Enquanto o índice carrega (`pending`), reserva o espaço com opções invisíveis estimadas pelo id, para a página não
  // pular quando o seletor aparece.
  import type { Quality } from '../../../shared/types';
  import { findVariant, itemBase, pickVariant, type Variant } from '../../../shared/variants';
  import { tierFromId } from '../format';
  import { tx } from '../i18n/index.svelte';
  import { go } from '../router';
  import { itemHref } from './itemLink';

  let { id, quality, variants, pending = false }: { id: string; quality: Quality; variants: Variant[]; pending?: boolean } = $props();

  const cur = $derived(findVariant(variants, id));
  const tiers = $derived.by(() => {
    if (!cur) return [];
    const list = [...new Set(variants.map((v) => v.tier))].filter((t) => t > 0);
    return list.map((t) => ({ tier: t, target: pickVariant(variants, t, cur.ench)! }));
  });
  const enchs = $derived(cur ? variants.filter((v) => v.tier === cur.tier) : []);
  const enchName = (n: number) => (n ? tx(`encantamento ${n}`, `encantamiento ${n}`) : tx('sem encantamento', 'sin encantamiento'));

  // Estimativa para o espaço reservado: item com tier 4+ costuma ir do T4 ao T8 com .0 a .4; abaixo disso, T1 a T8.
  // Montaria, ferramenta de coleta, móvel, diário, tomo e contrato não têm encantamento: sem a segunda linha.
  const guess = $derived.by(() => {
    const t = tierFromId(id);
    if (!t.tier) return null;
    const noEnch = /^(MOUNT|2H_TOOL_|FURNITUREITEM|JOURNAL|SKILLBOOK|LABOURER)/.test(itemBase(id));
    return t.tier >= 4
      ? { tiers: [4, 5, 6, 7, 8], enchs: noEnch ? [] : [0, 1, 2, 3, 4] }
      : { tiers: [1, 2, 3, 4, 5, 6, 7, 8], enchs: [] };
  });
</script>

{#if pending && guess}
  <div class="seg placeholder" aria-hidden="true">{#each guess.tiers as t}<span>T{t}</span>{/each}</div>
  {#if guess.enchs.length}<div class="seg placeholder" aria-hidden="true">{#each guess.enchs as e}<span>.{e}</span>{/each}</div>{/if}
{:else}
  {#if cur && tiers.length > 1}
    <nav class="seg" aria-label={tx('Tier', 'Tier')}>
      {#each tiers as t (t.tier)}
        {#if t.tier === cur.tier}
          <span aria-current="page">T{t.tier}</span>
        {:else}
          <a href={itemHref(t.target.id, quality)} onclick={go}>T{t.tier}</a>
        {/if}
      {/each}
    </nav>
  {/if}
  {#if cur && enchs.length > 1}
    <nav class="seg" aria-label={tx('Encantamento', 'Encantamiento')}>
      {#each enchs as v (v.id)}
        {#if v.ench === cur.ench}
          <span aria-current="page">.{v.ench}<span class="sr-only"> ({enchName(v.ench)})</span></span>
        {:else}
          <a href={itemHref(v.id, quality)} onclick={go}>.{v.ench}<span class="sr-only"> ({enchName(v.ench)})</span></a>
        {/if}
      {/each}
    </nav>
  {/if}
{/if}

<style>
  .placeholder { visibility: hidden; }
</style>
