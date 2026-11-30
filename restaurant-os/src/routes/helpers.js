'use strict';
const { all, get, run, insert, update } = require('../db');
const { HttpError, requirePerm, audit } = require('../auth');

/** Pick and coerce whitelisted fields from a request body. spec: {field: 'str'|'num'|'int'|'bool'|'json'|'date'} */
function pick(body, spec, { partial = false } = {}) {
  const out = {};
  for (const [k, type] of Object.entries(spec)) {
    if (!(k in (body || {}))) { if (!partial) continue; else continue; }
    let v = body[k];
    if (v === '' && type !== 'str') v = null;
    if (v === null || v === undefined) { out[k] = null; continue; }
    switch (type) {
      case 'str': out[k] = String(v).slice(0, 2000); break;
      case 'num': out[k] = Number(v); if (!Number.isFinite(out[k])) throw new HttpError(400, `Invalid number for ${k}`); break;
      case 'int': out[k] = parseInt(v, 10); if (!Number.isFinite(out[k])) throw new HttpError(400, `Invalid integer for ${k}`); break;
      case 'bool': out[k] = v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0; break;
      case 'json': out[k] = JSON.stringify(v); break;
      default: out[k] = v;
    }
  }
  return out;
}

/**
 * Register standard list/create/update/delete endpoints for a restaurant-scoped table.
 */
function crud(router, { path, table, fields, required = [], perm, viewPerm, order = 'id DESC', label, beforeSave, listSql }) {
  router.get(path, requirePerm(viewPerm || perm), (req, res) => {
    res.json(listSql ? all(listSql, req.rid) : all(`SELECT * FROM ${table} WHERE restaurant_id = ? ORDER BY ${order}`, req.rid));
  });
  router.post(path, requirePerm(perm), (req, res) => {
    const data = pick(req.body, fields);
    for (const f of required) if (data[f] === undefined || data[f] === null || data[f] === '') throw new HttpError(400, `${f} is required`);
    if (beforeSave) beforeSave(req, data, null);
    const id = insert(table, { ...data, restaurant_id: req.rid });
    audit(req, `${table}.create`, `${label || table} "${data.name || data.code || id}" created`);
    res.json(get(`SELECT * FROM ${table} WHERE id = ?`, id));
  });
  router.put(`${path}/:id`, requirePerm(perm), (req, res) => {
    const row = get(`SELECT * FROM ${table} WHERE id = ? AND restaurant_id = ?`, req.params.id, req.rid);
    if (!row) throw new HttpError(404, 'Not found');
    const data = pick(req.body, fields);
    if (beforeSave) beforeSave(req, data, row);
    update(table, row.id, data, req.rid);
    audit(req, `${table}.update`, `${label || table} "${row.name || row.code || row.id}" updated`);
    res.json(get(`SELECT * FROM ${table} WHERE id = ?`, row.id));
  });
  router.delete(`${path}/:id`, requirePerm(perm), (req, res) => {
    const row = get(`SELECT * FROM ${table} WHERE id = ? AND restaurant_id = ?`, req.params.id, req.rid);
    if (!row) throw new HttpError(404, 'Not found');
    run(`DELETE FROM ${table} WHERE id = ? AND restaurant_id = ?`, row.id, req.rid);
    audit(req, `${table}.delete`, `${label || table} "${row.name || row.code || row.id}" deleted`);
    res.json({ ok: true });
  });
}

/** Date range from query (?from=YYYY-MM-DD&to=YYYY-MM-DD), default last 30 days. */
function range(q, days = 30) {
  const iso = (d) => d.toISOString().slice(0, 10);
  const to = /^\d{4}-\d{2}-\d{2}$/.test(q.to || '') ? q.to : iso(new Date());
  const from = /^\d{4}-\d{2}-\d{2}$/.test(q.from || '') ? q.from : iso(new Date(Date.now() - (days - 1) * 864e5));
  return { from, to, fromTs: `${from} 00:00:00`, toTs: `${to} 23:59:59` };
}

module.exports = { pick, crud, range };
