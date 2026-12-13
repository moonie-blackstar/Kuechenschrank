'use strict';
const PLACES = { tk:'❄️ TK', kuehl:'🥛 Kühlschrank', schrank:'🫙 Schrank', einkauf:'🛒 Einkauf' };
const CATS = ['Obst & Gemüse','Milchprodukte & Eier','Fleisch & Fisch','Vegetarische Alternativen','Brot & Backwaren','Nudeln, Reis & Getreide','Konserven & Gläser','Fertiggerichte','Frühstück & Aufstriche','Backzutaten','Gewürze, Öle & Soßen','Snacks & Süßes','Getränke','Sonstiges'];
const UNITS = ['Stück','Packung','g','kg','ml','l','Dose','Glas','Flasche'];
const STEP = { g:100, ml:100, kg:0.5, l:0.5 };
const KEY = 'kuechenschrank-v1';
const $ = s => document.querySelector(s);
const form = $('#form'), dialog = $('#dialog');

let items = [];
try { items = clean(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch (e) {}
let place = 'tk', editing = null;

function clean(data) {
  if (!Array.isArray(data)) throw new Error('Format');
  return data.filter(i => i && typeof i.name === 'string' && i.place in PLACES && i.place !== 'einkauf')
    .map(i => ({
      id: String(i.id || newId()), name: i.name, place: i.place,
      qty: Math.max(0, Number(i.qty) || 0),
      unit: UNITS.includes(i.unit) ? i.unit : 'Stück',
      cat: CATS.includes(i.cat) ? i.cat : 'Sonstiges',
      date: /^\d{4}-\d{2}-\d{2}$/.test(i.date) ? i.date : ''
    }));
}
function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(items)); }
  catch (e) { alert('Speichern nicht möglich (z. B. privater Modus). Bitte eine Sicherung speichern.'); }
  render();
}
function daysLeft(date) {
  const [y, m, d] = date.split('-').map(Number), now = new Date();
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
}
function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
}
function dateTag(item) {
  if (!item.date || !item.qty) return '';
  const d = daysLeft(item.date), text = item.date.split('-').reverse().join('.');
  return el('small', {}, el('span', {
    className: 'tag' + (d < 0 ? ' late' : d <= 3 ? ' soon' : ''),
    textContent: d < 0 ? 'abgelaufen: ' + text : d === 0 ? 'heute fällig' : 'bis ' + text
  }));
}
function row(item) {
  const name = el('button', { type:'button', className:'name', onclick: () => open(item) }, item.name, dateTag(item));
  if (place === 'einkauf') {
    name.append(el('small', { textContent: PLACES[item.place] }));
    return el('li', {}, name, el('button', { type:'button', textContent:'Gekauft', onclick: () => open(item, true) }));
  }
  const change = dir => () => {
    item.qty = Math.max(0, Math.round((item.qty + dir * (STEP[item.unit] || 1)) * 100) / 100);
    save();
  };
  return el('li', {}, name,
    el('button', { type:'button', className:'step', textContent:'−', ariaLabel: item.name + ' weniger', onclick: change(-1) }),
    el('span', { className:'qty', textContent: item.qty.toLocaleString('de-DE') + ' ' + item.unit }),
    el('button', { type:'button', className:'step', textContent:'+', ariaLabel: item.name + ' mehr', onclick: change(1) }));
}
function render() {
  $('#tabs').replaceChildren(...Object.entries(PLACES).map(([id, label]) => {
    const n = items.filter(i => id === 'einkauf' ? !i.qty : i.place === id && i.qty).length;
    return el('button', { type:'button', ariaPressed: String(id === place), onclick: () => { place = id; render(); } },
      label, el('small', { textContent: n }));
  }));
  const due = items.filter(i => i.qty && i.date && daysLeft(i.date) <= 3).length;
  $('#summary').textContent = due ? due + (due === 1 ? ' Sache sollte' : ' Sachen sollten') + ' bald weg.' : 'Alles im Blick.';
  const q = $('#search').value.trim().toLowerCase();
  const shown = items.filter(i => (place === 'einkauf' ? !i.qty : i.place === place) && i.name.toLowerCase().includes(q));
  const groups = CATS.map(cat => {
    const list = shown.filter(i => i.cat === cat)
      .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || a.name.localeCompare(b.name, 'de'));
    return list.length ? el('section', {}, el('h2', { textContent: cat }), el('ul', {}, ...list.map(row))) : null;
  }).filter(Boolean);
  $('#list').replaceChildren(...(groups.length ? groups : [el('p', { className:'empty',
    textContent: q ? 'Nichts gefunden.' : place === 'einkauf' ? 'Nichts nachzukaufen.' : 'Noch leer. Füge unten etwas hinzu.' })]));
}
function open(item, bought = false) {
  editing = item || null;
  form.reset();
  $('#dtitle').textContent = bought ? 'Gekauft' : item ? 'Bearbeiten' : 'Neu hinzufügen';
  const v = item || { name:'', qty:1, unit:'Stück', place: place === 'einkauf' ? 'schrank' : place, cat: CATS[0], date:'' };
  for (const k of ['name','qty','unit','place','cat','date']) form.elements[k].value = v[k];
  if (bought) { form.elements.qty.value = 1; form.elements.date.value = ''; }
  $('#delete').hidden = !item;
  dialog.showModal();
}
form.elements.unit.append(...UNITS.map(u => new Option(u, u)));
form.elements.cat.append(...CATS.map(c => new Option(c, c)));
form.elements.place.append(...['tk','kuehl','schrank'].map(p => new Option(PLACES[p], p)));
form.addEventListener('submit', () => {
  const d = Object.fromEntries(new FormData(form));
  if (!d.name.trim()) return;
  const item = clean([{ ...d, name: d.name.trim(), id: editing?.id }])[0];
  if (editing) items[items.indexOf(editing)] = item; else items.push(item);
  if (place !== 'einkauf') place = item.place;
  save();
});
$('#add').onclick = () => open();
$('#cancel').onclick = () => dialog.close();
$('#delete').onclick = () => {
  if (confirm('„' + editing.name + '“ löschen?')) { items = items.filter(i => i !== editing); dialog.close(); save(); }
};
$('#search').oninput = render;
$('#export').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(items, null, 2)], { type:'application/json' }));
  el('a', { href:url, download:'kuechenschrank-sicherung.json' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('#import').onclick = () => $('#file').click();
$('#file').onchange = async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = clean(JSON.parse(await file.text()));
    if (confirm('Aktuellen Bestand durch die Sicherung ersetzen?')) { items = data; save(); }
  } catch (err) { alert('Diese Datei konnte nicht gelesen werden.'); }
};
render();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');
