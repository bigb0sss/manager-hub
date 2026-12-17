import { list, post, put, del, esc, bind, formModal, badge, fmtDate, relDays, today, daysBetween, empty, opts, toast } from '../lib.js';

export const CERT_STATUS = { earned: 'Earned', in_progress: 'In progress', planned: 'Planned', expired: 'Expired' };
const STATUS_TONE = { earned: 'good', in_progress: 'info', planned: 'muted', expired: 'bad' };
const EXPIRY_WARN_DAYS = 60;

/** Effective status: an "earned" cert past its expiry date counts as expired. */
export function certState(c) {
  if (c.status === 'earned' && c.expiry_date) {
    const d = daysBetween(today(), c.expiry_date);
    if (d < 0) return { status: 'expired', note: `expired ${relDays(c.expiry_date)}`, tone: 'bad' };
    if (d <= EXPIRY_WARN_DAYS) return { status: 'earned', note: `expires ${relDays(c.expiry_date)}`, tone: 'warn' };
  }
  return { status: c.status, note: '', tone: STATUS_TONE[c.status] };
}

function openCertModal({ cert, personId, onSaved }) {
  formModal({
    title: cert ? 'Edit certificate' : 'Add certificate',
    fields: [
      { name: 'name', label: 'Certificate', required: true, placeholder: 'AWS Certified Solutions Architect – Associate' },
      { name: 'issuer', label: 'Issuer', placeholder: 'Amazon Web Services' },
      { name: 'status', label: 'Status', type: 'select', options: opts(CERT_STATUS) },
      { name: 'target_date', label: 'Target date (if planned / in progress)', type: 'date' },
      { name: 'earned_date', label: 'Date earned', type: 'date' },
      { name: 'expiry_date', label: 'Expiry date', type: 'date', help: `Dashboard warns ${EXPIRY_WARN_DAYS} days before expiry` },
      { name: 'credential_id', label: 'Credential ID' },
      { name: 'cost', label: 'Cost / budget used', placeholder: '$150 (learning budget)' },
      { name: 'url', label: 'Verification link', type: 'url', wide: true },
      { name: 'notes', label: 'Notes', type: 'textarea', rows: 2, wide: true, placeholder: 'Why it matters, study plan, related goal…' },
    ],
    values: cert || { status: 'earned' },
    onSubmit: async (data) => {
      data.person_id = personId;
      if (cert) await put(`/api/certifications/${cert.id}`, data);
      else await post('/api/certifications', data);
      toast('Saved');
      onSaved();
    },
    onDelete: cert ? async () => { await del(`/api/certifications/${cert.id}`); onSaved(); } : null,
  });
}

export async function certificatesPanel(el, personId) {
  let certs = [];
  async function render() {
    certs = await list('certifications', { person_id: personId });
    const withState = certs.map((c) => ({ ...c, st: certState(c) }));
    const count = (s) => withState.filter((c) => c.st.status === s).length;
    const order = { in_progress: 0, planned: 1, earned: 2, expired: 3 };
    withState.sort((a, b) => order[a.st.status] - order[b.st.status] || String(b.earned_date || '').localeCompare(String(a.earned_date || '')));

    el.innerHTML = `
      <div class="toolbar">
        <div>${badge(`${count('earned')} earned`, 'good')} ${badge(`${count('in_progress')} in progress`, 'info')} ${badge(`${count('planned')} planned`)}
          ${count('expired') ? badge(`${count('expired')} expired`, 'bad') : ''}</div>
        <button class="btn primary" data-act="add">+ Add certificate</button>
      </div>
      <section class="card">
        ${withState.length ? `<div class="table-wrap"><table>
          <thead><tr><th>Certificate</th><th>Status</th><th>Earned</th><th>Expires</th><th>Credential</th><th></th></tr></thead>
          <tbody>${withState.map((c) => `<tr>
            <td><b>${esc(c.name)}</b>${c.issuer ? `<div class="small muted">${esc(c.issuer)}</div>` : ''}${c.notes ? `<div class="small muted">${esc(c.notes)}</div>` : ''}</td>
            <td>${badge(CERT_STATUS[c.st.status], STATUS_TONE[c.st.status])}${c.st.note ? `<div class="small ${c.st.tone === 'bad' ? 'text-bad' : 'text-warn'}">${esc(c.st.note)}</div>` : ''}
              ${['planned', 'in_progress'].includes(c.status) && c.target_date ? `<div class="small muted">target ${fmtDate(c.target_date)}</div>` : ''}</td>
            <td>${c.earned_date ? fmtDate(c.earned_date) : '<span class="muted">—</span>'}</td>
            <td>${c.expiry_date ? fmtDate(c.expiry_date) : `<span class="muted">${c.status === 'earned' ? 'No expiry' : '—'}</span>`}</td>
            <td class="small">${c.credential_id ? `<span class="mono">${esc(c.credential_id)}</span>` : ''}
              ${c.url ? `<div><a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">Verify ↗</a></div>` : ''}</td>
            <td><button class="btn small ghost" data-act="edit" data-id="${c.id}">Edit</button></td>
          </tr>`).join('')}</tbody>
        </table></div>`
          : empty('No certificates tracked yet. Add ones they hold, are studying for, or plan to take.')}
      </section>`;
  }
  bind(el, {
    add: () => openCertModal({ personId, onSaved: render }),
    edit: (b) => openCertModal({ cert: certs.find((c) => c.id === Number(b.dataset.id)), personId, onSaved: render }),
  });
  await render();
}
