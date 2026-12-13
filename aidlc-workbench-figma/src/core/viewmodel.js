'use strict';
// O que as webviews recebem: estado + dados derivados calculados no host (validações, diffs, migrações).
const wf = require('./workflow');
const catalog = require('./catalog');
const { previewMigration } = require('./migration');
const { checklist } = require('./workspace');
const { permissionsView } = require('./permissions');

function buildView(state, listings) {
  const pending = !state.workspace.setupCompletedAt;
  const view = {
    setupRequired: pending,
    checklist: checklist(state),
    marketplace: listings,
    validations: {}, diffs: {}, migrations: {}, usage: {}, updates: {}, permissions: {},
  };
  // RN-65: com a squad pendente, nenhuma demanda ou evento é exposto.
  view.state = pending ? Object.assign({}, state, { demands: [], events: [] }) : state;
  if (pending) return view;

  for (const w of state.workflows) {
    if (!w.draft) continue;
    view.validations[w.id] = wf.validateWorkflow(w.draft.stages, state.catalog, state.workspace);
    const last = wf.latest(w);
    view.diffs[w.id] = wf.diffStages(last ? last.stages : null, w.draft.stages, state.catalog);
  }
  for (const d of state.demands) {
    if (d.status !== 'active') continue;
    const w = state.workflows.find((x) => x.id === d.workflow.id);
    const last = w && wf.latest(w);
    if (last && last.number > d.workflow.version) {
      try { view.migrations[d.id] = previewMigration(state, d, last.number); } catch (e) { /* versão ausente: sem banner */ }
    }
  }
  for (const a of state.catalog.agents) view.usage[a.id] = catalog.references(state, 'agent', a.id);
  for (const x of state.catalog.skills) view.usage[x.id] = catalog.references(state, 'skill', x.id);
  view.updates = catalog.updatesAvailable(state.catalog, listings);
  view.permissions = permissionsView(state);
  return view;
}

module.exports = { buildView };
