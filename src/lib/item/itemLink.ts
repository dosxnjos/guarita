// Link para a tela de outro item levando a qualidade escolhida, quando o destino tem qualidade (Normal = sem `?q=`).
import type { Quality } from '../../../shared/types';
import { hasQuality } from '../../../shared/variants';
import { href } from '../i18n/index.svelte';

export function itemHref(id: string, quality: Quality): string {
  const q = quality !== 1 && hasQuality(id) ? `?q=${quality}` : '';
  // "@" do encantamento fica literal, como nos links da página inicial (/item/T4_BAG@1, não T4_BAG%401).
  return href(`/item/${encodeURIComponent(id).replace(/%40/g, '@')}${q}`);
}
