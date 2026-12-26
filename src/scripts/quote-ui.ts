/**
 * Liga a lista de orçamento à interface de todas as páginas:
 * contador no cabeçalho, botões "adicionar" dos cards e da página do tecido,
 * e o aviso de confirmação.
 */
import { addItem, removeItem, getItems, CHANGE_EVENT } from './quote';

function sync() {
  const items = getItems();
  const ids = new Set(items.map((i) => i.id));

  for (const el of document.querySelectorAll<HTMLElement>('[data-quote-count]')) {
    el.textContent = String(items.length);
    el.hidden = items.length === 0;
  }
  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-quote-toggle]')) {
    const added = ids.has(btn.dataset.id ?? '');
    btn.setAttribute('aria-pressed', String(added));
    const name = btn.dataset.name ?? 'tecido';
    btn.setAttribute(
      'aria-label',
      added ? `Remover ${name} da lista de orçamento` : `Adicionar ${name} à lista de orçamento`
    );
    btn.title = added ? 'Remover da lista de orçamento' : 'Adicionar à lista de orçamento';
  }
  for (const el of document.querySelectorAll<HTMLElement>('[data-quote-added]')) {
    el.hidden = !ids.has(el.dataset.quoteAdded ?? '');
  }
}

let toastTimer: number | undefined;
function toast(text: string) {
  const el = document.getElementById('quote-toast');
  if (!el) return;
  const msg = el.querySelector<HTMLElement>('[data-toast-text]');
  if (msg) msg.textContent = text;
  el.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (el.hidden = true), 5000);
}

document.addEventListener('click', (e) => {
  const target = e.target as HTMLElement | null;
  const toggle = target?.closest<HTMLButtonElement>('[data-quote-toggle]');
  if (toggle) {
    e.preventDefault();
    const { id, name } = toggle.dataset;
    if (!id || !name) return;
    if (toggle.getAttribute('aria-pressed') === 'true') {
      removeItem(id);
      toast(`${name} saiu da lista de orçamento.`);
    } else {
      addItem(id, name);
      toast(`${name} entrou na lista de orçamento.`);
    }
  }
});

document.addEventListener('submit', (e) => {
  const form = (e.target as HTMLElement | null)?.closest<HTMLFormElement>('[data-quote-form]');
  if (!form) return;
  e.preventDefault();
  const { id, name } = form.dataset;
  if (!id || !name) return;
  const raw = new FormData(form).get('meters');
  const meters = Number(String(raw ?? '').replace(',', '.'));
  addItem(id, name, Number.isFinite(meters) && meters > 0 ? meters : null);
  toast(`${name} entrou na lista de orçamento.`);
});

document.addEventListener(CHANGE_EVENT, sync);
// Outra aba alterou a lista.
window.addEventListener('storage', sync);
sync();
