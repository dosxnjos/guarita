<script lang="ts">
  // "Mesmo poder, outro preço": no equipamento, tier + encantamento dá o poder base (4.4 = 5.3 = 6.2 = 7.1 = 8.0).
  // Lista as variações equivalentes que existem com o menor preço de venda visto de cada uma (uma consulta só ao
  // /api/prices, todas as cidades, na qualidade escolhida). Some quando o item não tem equivalente.
  import { untrack } from 'svelte';
  import type { ItemsIndex } from '../../../shared/items';
  import { itemName, tierLabel } from '../../../shared/items';
  import type { Quality } from '../../../shared/types';
  import { cheapestSeen, equivalents, type SeenPrice, type Variant } from '../../../shared/variants';
  import { api } from '../api';
  import { cityName, citySlug, qualityName } from '../format';
  import { getLocale, tx } from '../i18n/index.svelte';
  import { go } from '../router';
  import { scrollFocus } from '../ui/scrollFocus';
  import Money from '../ui/Money.svelte';
  import AgeDot from '../ui/AgeDot.svelte';
  import { itemHref } from './itemLink';

  let { id, quality, variants, index }: { id: string; quality: Quality; variants: Variant[]; index: ItemsIndex | null } = $props();

  const eq = $derived(equivalents(variants, id));
  /** "4.4, 5.3, 6.2, 7.1 e 8.0" (sempre com o encantamento, inclusive .0). */
  const powerList = $derived.by(() => {
    const parts = eq.map((v) => `${v.tier}.${v.ench}`);
    return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} ${tx('e', 'y')} ${parts.at(-1)}` : parts.join('');
  });
  const key = $derived(eq.map((v) => v.id).join(','));
  let seen = $state<SeenPrice[] | null>(null);
  let loading = $state(false);
  let error = $state('');
  let seq = 0;

  async function load(ids: string[], q: Quality) {
    const my = ++seq;
    loading = true;
    error = '';
    try {
      const r = await api.prices(ids, q);
      if (my !== seq) return;
      seen = cheapestSeen(r.rows, ids, q);
    } catch (e) {
      if (my !== seq) return;
      error = e instanceof Error ? e.message : tx('Erro desconhecido.', 'Error desconocido.');
    } finally {
      if (my === seq) loading = false;
    }
  }

  $effect(() => {
    const k = key;
    const q = quality;
    untrack(() => {
      seen = null;
      if (k) load(k.split(','), q);
    });
  });

  const L = $derived(getLocale());
  const byId = $derived(new Map((seen ?? []).map((s) => [s.id, s])));
  const priced = $derived((seen ?? []).filter((s) => s.price !== null));
  const cheapest = $derived(priced.length >= 2 ? priced.reduce((a, b) => (b.price! < a.price! ? b : a)).id : null);
  const up = $derived(id.toUpperCase());
  const nameOf = (v: Variant) => (index ? itemName(index, v.id) : v.id);
</script>

{#if eq.length >= 2}
  <h2>{tx('Mesmo poder, outro preço', 'Mismo poder, otro precio')}</h2>
  <p class="small muted" style="margin-top:0">{tx(
    `No equipamento, tier e encantamento somam o mesmo poder base: ${powerList} equivalem. Menor preço de venda visto nas cidades nas últimas 24 h (sem o Black Market), na qualidade ${qualityName(quality, L).toLowerCase()}.`,
    `En el equipo, tier y encantamiento suman el mismo poder base: ${powerList} equivalen. Precio de venta más bajo visto en las ciudades en las últimas 24 h (sin el Mercado Negro), en calidad ${qualityName(quality, L).toLowerCase()}.`,
  )}</p>
  {#if error}
    <p class="callout warn small">{tx(`Não deu para buscar os preços (${error}).`, `No se pudieron buscar los precios (${error}).`)}
      <button type="button" class="linkbtn" onclick={() => load(key.split(','), quality)}>{tx('Tentar de novo', 'Intentar de nuevo')}</button></p>
  {/if}
  <div class="table-wrap" use:scrollFocus>
    <table class="data" aria-busy={loading}>
      <caption class="sr-only">{tx('Variações com o mesmo poder base e o menor preço de venda visto de cada uma', 'Variantes con el mismo poder base y el precio de venta más bajo visto de cada una')}</caption>
      <thead>
        <tr>
          <th scope="col">{tx('Variação', 'Variante')}</th>
          <th scope="col" class="num">{tx('Mais barato visto', 'Más barato visto')}</th>
          <th scope="col">{tx('Cidade', 'Ciudad')}</th>
          <th scope="col">{tx('Idade', 'Antigüedad')}</th>
        </tr>
      </thead>
      <tbody>
        {#each eq as v (v.id)}
          {@const s = byId.get(v.id)}
          {@const self = v.id.toUpperCase() === up}
          <tr class:highlight={cheapest === v.id}>
            <th scope="row">
              {#if self}
                <span>{tierLabel(v.tier, v.ench)}</span> <span class="small muted">{tx('(este item)', '(este objeto)')}</span>
              {:else}
                <!-- texto de link comum (cor e sublinhado do site), para não parecer igual à linha do item atual -->
                <a href={itemHref(v.id, quality)} onclick={go} title={nameOf(v)}>{tierLabel(v.tier, v.ench)}</a>
              {/if}
              {#if cheapest === v.id}<span class="tag good">{tx('mais barato', 'más barato')}</span>{/if}
            </th>
            {#if s}
              <td class="num">{#if s.price !== null}<Money value={s.price} />{:else}<span class="small muted">{tx('sem preço recente', 'sin precio reciente')}</span>{/if}</td>
              <td>{#if s.city}<span class="city-name city-{citySlug(s.city)}">{cityName(s.city, L)}</span>{/if}</td>
              <td>{#if s.price !== null}<AgeDot min={s.ageMin} />{/if}</td>
            {:else}
              <td class="num"><span class="small muted">{loading ? tx('carregando…', 'cargando…') : '—'}</span></td><td></td><td></td>
            {/if}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}
