/**
 * Lista de orçamento: o visitante junta tecidos (com metragem e observação)
 * e envia tudo de uma vez pelo WhatsApp. Fica salva só no navegador
 * (localStorage); nada é enviado ao servidor.
 */
export interface QuoteItem {
  id: string;
  name: string;
  /** Metragem desejada; null = a definir com a equipe. */
  meters: number | null;
  /** Cor, estampa ou observação do item. */
  note: string;
}

const KEY = 'rosolen:orcamento';
export const CHANGE_EVENT = 'quote:change';

export function getItems(): QuoteItem[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (i): i is QuoteItem => Boolean(i) && typeof i.id === 'string' && typeof i.name === 'string'
      )
      .map((i) => ({
        id: i.id,
        name: i.name,
        meters: typeof i.meters === 'number' && i.meters > 0 ? i.meters : null,
        note: typeof i.note === 'string' ? i.note : '',
      }));
  } catch {
    return [];
  }
}

function save(items: QuoteItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    // Navegação privada ou armazenamento bloqueado: a lista vale só para esta página.
  }
  document.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

export const hasItem = (id: string) => getItems().some((i) => i.id === id);

/** Adiciona o tecido; se já estiver na lista, só atualiza a metragem informada. */
export function addItem(id: string, name: string, meters: number | null = null) {
  const items = getItems();
  const existing = items.find((i) => i.id === id);
  if (existing) {
    if (meters) existing.meters = meters;
  } else {
    items.push({ id, name, meters, note: '' });
  }
  save(items);
}

export function updateItem(id: string, patch: Partial<Pick<QuoteItem, 'meters' | 'note'>>) {
  const items = getItems();
  const item = items.find((i) => i.id === id);
  if (!item) return;
  Object.assign(item, patch);
  save(items);
}

export function removeItem(id: string) {
  save(getItems().filter((i) => i.id !== id));
}

export function clearItems() {
  save([]);
}

export const formatMeters = (n: number) =>
  `${n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} m`;

/** Texto da mensagem enviada pelo WhatsApp. */
export function buildMessage(items: QuoteItem[], opts: { wholesale: boolean; notes: string }) {
  const lines = items.map((item, i) => {
    const qty = item.meters ? formatMeters(item.meters) : 'metragem a definir';
    const note = item.note.trim() ? ` (${item.note.trim()})` : '';
    return `${i + 1}. ${item.name}: ${qty}${note}`;
  });
  return [
    'Olá! Montei esta lista no site da Rosolen Têxtil e gostaria de um orçamento:',
    '',
    ...lines,
    '',
    opts.wholesale ? 'Compra para confecção (atacado).' : 'Compra no varejo.',
    ...(opts.notes.trim() ? [`Observações: ${opts.notes.trim()}`] : []),
  ].join('\n');
}
