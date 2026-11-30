import { api, esc, icon, money, on, fail, toast, modal, confirmBox, num, catColor } from '../core.js';
import { can, state } from '../app.js';

export default async function menuView(el) {
  let items = [], cats = [], cat = 'all', q = '';
  const editable = can('menu');
  el.innerHTML = `<div class="page-h"><div><h1>Menu</h1><p>Dishes, prices, modifiers, recipes and food-cost margins.</p></div>
    <div class="row">${editable ? `<button class="btn" id="cats">${icon('settings')} Categories</button><button class="btn primary" id="add">${icon('plus')} Add item</button>` : ''}
    <a class="btn" target="_blank" rel="noopener" href="/m/${esc(state.restaurant.slug)}">${icon('external')} Guest menu</a></div></div>
    <div class="grid g4" id="kpis" style="margin-bottom:16px"></div>
    <div class="card"><div class="card-b row wrap" style="border-bottom:1px solid var(--border)"><div class="row wrap" id="cf" style="gap:6px"></div><div class="grow"></div>
      <div class="input-icon" style="width:240px">${icon('search')}<input id="q" placeholder="Search dishes"></div></div><div class="tbl-wrap" id="list"></div></div>`;
  const $ = (s) => el.querySelector(s);

  async function load() { [items, cats] = await Promise.all([api('menu'), api('categories')]); paint(); }
  function paint() {
    const avgMargin = items.length ? items.reduce((s, i) => s + (i.price ? (i.price - i.cost) / i.price : 0), 0) / items.length * 100 : 0;
    $('#kpis').innerHTML = `<div class="card kpi"><div class="label">Menu items</div><div class="value">${items.length}</div></div>
      <div class="card kpi"><div class="label">Categories</div><div class="value">${cats.length}</div></div>
      <div class="card kpi"><div class="label">Average margin</div><div class="value">${avgMargin.toFixed(1)}%</div></div>
      <div class="card kpi"><div class="label">Unavailable / out of stock</div><div class="value" style="color:var(--red)">${items.filter((i) => !i.available || i.out_of_stock).length}</div></div>`;
    const col = Object.fromEntries(cats.map((c, i) => [c.id, catColor(i)]));
    $('#cf').innerHTML = [{ id: 'all', name: 'All' }, ...cats].map((c) => `<button class="chip ${String(cat) === String(c.id) ? 'on' : ''}" data-c="${c.id}">${col[c.id] ? `<span class="swatch" style="background:${col[c.id]}"></span>` : ''}${esc(c.name)}</button>`).join('');
    const list = items.filter((i) => (cat === 'all' || String(i.category_id) === String(cat)) && (!q || i.name.toLowerCase().includes(q)));
    $('#list').innerHTML = `<table class="tbl"><thead><tr><th>Item</th><th>Category</th><th class="r">Price</th><th class="r">Cost</th><th class="r">Margin</th><th>Recipe</th><th>Available</th>${editable ? '<th></th>' : ''}</tr></thead><tbody>
      ${list.map((i) => {
        const mg = i.price ? ((i.price - i.cost) / i.price) * 100 : 0;
        return `<tr><td><div class="row">${i.image ? `<img src="${esc(i.image)}" alt="" style="width:46px;height:46px;border-radius:10px;object-fit:cover;flex:none">` : `<span class="swatch" style="background:${col[i.category_id] || 'var(--border-2)'};height:36px;width:4px;border-radius:2px"></span>`}<div><b>${esc(i.name)}</b> ${i.veg ? '<span class="veg" title="Vegetarian"></span>' : ''} ${i.spicy ? icon('fire', 'ic-spicy') : ''} ${i.popular ? '<span class="badge accent">Featured</span>' : ''}
          <div class="tiny muted" style="max-width:380px">${esc(i.description)}</div>${i.modifiers.length ? `<div class="tiny faint">${i.modifiers.length} modifiers</div>` : ''}</div></div></td>
          <td>${esc(i.category_name || '—')}</td><td class="r num"><b>${money(i.price)}</b></td><td class="r num muted">${money(i.cost)}</td>
          <td class="r"><span class="badge ${mg >= 65 ? 'green' : mg >= 50 ? 'amber' : 'red'}">${mg.toFixed(0)}%</span></td>
          <td>${i.recipe_count ? `<span class="badge blue">${i.recipe_count} ingredients</span>` : '<span class="faint small">—</span>'}${i.out_of_stock ? ' <span class="badge red">Out of stock</span>' : ''}</td>
          <td><label class="check"><input type="checkbox" data-av="${i.id}" ${i.available ? 'checked' : ''} ${editable || can('kitchen') ? '' : 'disabled'}></label></td>
          ${editable ? `<td class="r"><div class="row" style="gap:4px;justify-content:flex-end"><button class="btn sm" data-recipe="${i.id}">${icon('inventory')} Recipe</button><button class="btn sm ghost icon" data-edit="${i.id}">${icon('edit')}</button></div></td>` : ''}</tr>`;
      }).join('')}</tbody></table>${!list.length ? '<div class="empty">No items</div>' : ''}`;
  }

  function itemForm(it = { modifiers: [], available: 1, prep_time: 10 }) {
    let mods = [...(it.modifiers || [])];
    const modRows = () => mods.map((m, i) => `<div class="row" style="margin-bottom:6px"><input data-mn="${i}" value="${esc(m.name)}" placeholder="Option name"><input data-mp="${i}" type="number" step="0.01" value="${m.price}" style="width:110px" placeholder="+ price"><button type="button" class="btn icon ghost" data-mrm="${i}">${icon('x')}</button></div>`).join('');
    modal({
      title: it.id ? `Edit ${esc(it.name)}` : 'New menu item', size: 'wide',
      body: `<div class="grid g2"><label class="field">Name<input name="name" required value="${esc(it.name || '')}"></label>
        <label class="field">Category<select name="category_id">${cats.map((c) => `<option value="${c.id}" ${it.category_id === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
        <label class="field span2">Description<textarea name="description" style="min-height:60px">${esc(it.description || '')}</textarea></label>
        <label class="field">Price (${state.restaurant.currency})<input name="price" type="number" step="0.01" min="0" required value="${it.price ?? ''}"></label>
        <label class="field">Food cost<input name="cost" type="number" step="0.01" min="0" value="${it.cost ?? 0}"></label>
        <label class="field">Prep time (minutes)<input name="prep_time" type="number" min="0" value="${it.prep_time ?? 10}"></label>
        <div class="field">Dish photo (optional)<div class="photo-pick"><img id="ph-prev" alt="" ${it.image ? `src="${esc(it.image)}"` : 'hidden'}>
          <label class="btn sm">${icon('upload')} <span>${it.image ? 'Change photo' : 'Upload photo'}</span><input type="file" id="ph-file" accept="image/*" hidden></label>
          <button type="button" class="btn sm ghost" id="ph-clear" ${it.image ? '' : 'hidden'}>Remove</button></div>
          <input name="image" type="hidden" value="${esc(it.image || '')}"></div>
        <div class="row wrap span2" style="gap:18px"><label class="check"><input type="checkbox" name="available" ${it.available ? 'checked' : ''}> Available</label><label class="check"><input type="checkbox" name="veg" ${it.veg ? 'checked' : ''}> Vegetarian</label>
          <label class="check"><input type="checkbox" name="spicy" ${it.spicy ? 'checked' : ''}> Spicy</label><label class="check"><input type="checkbox" name="popular" ${it.popular ? 'checked' : ''}> Featured / popular</label></div>
        <div class="span2"><div class="row between" style="margin:8px 0"><h3>Modifiers & add-ons</h3><button type="button" class="btn sm" data-madd>${icon('plus')} Add option</button></div><div id="mods">${modRows()}</div></div></div>`,
      foot: `${it.id ? `<button type="button" class="btn danger" data-del>${icon('trash')} Delete</button><span class="grow"></span>` : ''}<button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Save item</button>`,
      onOpen: ({ el: m, close }) => {
        const sync = () => { m.querySelectorAll('[data-mn]').forEach((x) => { mods[x.dataset.mn].name = x.value; }); m.querySelectorAll('[data-mp]').forEach((x) => { mods[x.dataset.mp].price = Number(x.value) || 0; }); };
        m.querySelector('[data-madd]').onclick = () => { sync(); mods.push({ name: '', price: 0 }); m.querySelector('#mods').innerHTML = modRows(); };
        on(m, 'click', '[data-mrm]', (e, b) => { sync(); mods.splice(b.dataset.mrm, 1); m.querySelector('#mods').innerHTML = modRows(); });
        m.addEventListener('input', sync);
        // dish photo: shrink on the phone/PC (max 900px JPEG) before uploading
        const prev = m.querySelector('#ph-prev'), img = m.querySelector('[name=image]'), clear = m.querySelector('#ph-clear');
        m.querySelector('#ph-file').addEventListener('change', async (e) => {
          const f = e.target.files[0]; if (!f) return;
          const lbl = e.target.parentElement.querySelector('span'); lbl.textContent = 'Uploading…';
          try {
            const bmp = await createImageBitmap(f);
            const k = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
            const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
            c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
            const { url } = await api('uploads', { method: 'POST', body: { data: c.toDataURL('image/jpeg', 0.82) } });
            img.value = url; prev.src = url; prev.hidden = false; clear.hidden = false; lbl.textContent = 'Change photo';
          } catch (err) { lbl.textContent = 'Upload photo'; fail(err.status ? err : new Error('Could not read that photo. Please choose a JPG or PNG picture.')); }
          e.target.value = '';
        });
        clear.onclick = () => { img.value = ''; prev.hidden = true; clear.hidden = true; };
        m.querySelector('[data-del]')?.addEventListener('click', async () => {
          if (!(await confirmBox(`Delete "${esc(it.name)}" from the menu?`, { ok: 'Delete' }))) return;
          await api(`menu/${it.id}`, { method: 'DELETE' }); close(); toast('Item deleted'); load();
        });
      },
      onSubmit: async (d) => {
        const body = { ...d, modifiers: mods.filter((x) => x.name.trim()) };
        await api(it.id ? `menu/${it.id}` : 'menu', { method: it.id ? 'PUT' : 'POST', body });
        toast('Menu item saved', 'success'); load();
      },
    });
  }

  async function recipeForm(it) {
    const [lines, inv] = await Promise.all([api(`menu/${it.id}/recipe`), api('inventory')]);
    let rows = lines.map((l) => ({ inventory_id: l.inventory_id, qty: l.qty }));
    const unitCost = (id) => inv.find((x) => x.id === Number(id))?.cost_per_unit || 0;
    const paintRows = (m) => {
      const cost = rows.reduce((s, r) => s + unitCost(r.inventory_id) * r.qty, 0);
      m.querySelector('#rrows').innerHTML = rows.map((r, i) => `<div class="row" style="margin-bottom:6px"><select data-ri="${i}">${inv.map((x) => `<option value="${x.id}" ${x.id === Number(r.inventory_id) ? 'selected' : ''}>${esc(x.name)} (${esc(x.unit)})</option>`).join('')}</select>
        <input data-rq="${i}" type="number" step="0.001" min="0" value="${r.qty}" style="width:120px"><span class="small muted num" style="width:80px">${money(unitCost(r.inventory_id) * r.qty)}</span><button type="button" class="btn icon ghost" data-rrm="${i}">${icon('x')}</button></div>`).join('') || '<div class="empty small">No ingredients — stock won’t be deducted for this dish.</div>';
      m.querySelector('#rcost').innerHTML = `Recipe cost: <b>${money(cost)}</b> · Price ${money(it.price)} · Margin <b>${it.price ? (((it.price - cost) / it.price) * 100).toFixed(1) : 0}%</b>`;
    };
    modal({
      title: `Recipe · ${esc(it.name)}`, size: 'wide',
      body: `<p class="muted" style="margin-top:0">Each sale automatically deducts these quantities from inventory.</p><div id="rrows"></div>
        <button type="button" class="btn sm" data-radd>${icon('plus')} Add ingredient</button>
        <div class="card" style="padding:12px;margin-top:14px;background:var(--surface-2)" id="rcost"></div>
        <label class="check" style="margin-top:12px"><input type="checkbox" name="updateCost" checked> Update the dish's food cost from this recipe</label>`,
      onOpen: ({ el: m }) => {
        paintRows(m);
        m.querySelector('[data-radd]').onclick = () => { if (!inv.length) return toast('Add inventory items first', 'error'); rows.push({ inventory_id: inv[0].id, qty: 0.1 }); paintRows(m); };
        on(m, 'click', '[data-rrm]', (e, b) => { rows.splice(b.dataset.rrm, 1); paintRows(m); });
        m.addEventListener('change', (e) => {
          if (e.target.dataset.ri !== undefined) { rows[e.target.dataset.ri].inventory_id = Number(e.target.value); paintRows(m); }
          if (e.target.dataset.rq !== undefined) { rows[e.target.dataset.rq].qty = Number(e.target.value) || 0; paintRows(m); }
        });
      },
      onSubmit: async (d) => { await api(`menu/${it.id}/recipe`, { method: 'PUT', body: { lines: rows, updateCost: d.updateCost } }); toast('Recipe saved', 'success'); load(); },
    });
  }

  function categories() {
    const paintC = (m) => { m.querySelector('#clist').innerHTML = cats.map((c) => `<div class="list-item"><span class="swatch" style="background:${catColor(cats.indexOf(c))}"></span><input data-cn="${c.id}" value="${esc(c.name)}"><select data-cs="${c.id}" style="width:130px">${['kitchen', 'bar', 'dessert'].map((s) => `<option ${c.station === s ? 'selected' : ''}>${s}</option>`).join('')}</select><button type="button" class="btn icon ghost danger" data-cd="${c.id}">${icon('trash')}</button></div>`).join(''); };
    modal({
      title: 'Menu categories', foot: '<button type="button" class="btn primary" data-close>Done</button>',
      body: `<p class="muted" style="margin-top:0">The station decides which kitchen display screen receives the tickets.</p><div id="clist"></div>
        <div class="row" style="margin-top:12px"><input id="nn" placeholder="New category name"><button type="button" class="btn primary" id="cadd">${icon('plus')} Add</button></div>`,
      onOpen: ({ el: m }) => {
        paintC(m);
        m.querySelector('#cadd').onclick = async () => {
          try { const name = m.querySelector('#nn').value.trim(); if (!name) return; await api('categories-admin', { method: 'POST', body: { name, sort: cats.length } }); cats = await api('categories'); paintC(m); m.querySelector('#nn').value = ''; load(); } catch (e) { fail(e); }
        };
        m.addEventListener('change', async (e) => {
          const id = e.target.dataset.cn || e.target.dataset.cs; if (!id) return;
          const body = e.target.dataset.cn ? { name: e.target.value } : { station: e.target.value };
          try { await api(`categories-admin/${id}`, { method: 'PUT', body }); cats = await api('categories'); load(); } catch (err) { fail(err); }
        });
        on(m, 'click', '[data-cd]', async (e, b) => {
          if (!(await confirmBox('Delete this category? Items in it become uncategorised.', { ok: 'Delete' }))) return;
          try { await api(`categories-admin/${b.dataset.cd}`, { method: 'DELETE' }); cats = await api('categories'); paintC(m); load(); } catch (err) { fail(err); }
        });
      },
    });
  }

  on(el, 'click', '[data-c]', (e, b) => { cat = b.dataset.c; paint(); });
  $('#q').oninput = (e) => { q = e.target.value.toLowerCase(); paint(); };
  on(el, 'click', '[data-edit]', (e, b) => itemForm(items.find((i) => i.id === Number(b.dataset.edit))));
  on(el, 'click', '[data-recipe]', (e, b) => recipeForm(items.find((i) => i.id === Number(b.dataset.recipe))).catch(fail));
  on(el, 'change', '[data-av]', async (e, c) => { try { await api(`menu/${c.dataset.av}/availability`, { method: 'POST', body: { available: c.checked } }); toast(c.checked ? 'Item available' : 'Item marked unavailable'); load(); } catch (err) { fail(err); } });
  $('#add')?.addEventListener('click', () => itemForm({ modifiers: [], available: 1, prep_time: 10, category_id: cat !== 'all' ? Number(cat) : undefined }));
  $('#cats')?.addEventListener('click', categories);
  await load();
  void num;
}
