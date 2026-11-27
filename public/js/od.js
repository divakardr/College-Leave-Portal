import { $, esc, state, api, bindForm, errorBox, heading } from './common.js';

export function odDetails(l) {
  if (l.application_type !== 'OD') return '';
  return `<div class="review-block"><h3>On Duty (OD)</h3>
    <p><strong>Organisation / Event:</strong> ${esc(l.organisation)}</p>
    <p>Student confirmed completion of college formalities at submission. Staff must verify both letters.</p>
    <div class="actions">
      <a class="btn secondary small" href="/api/od/${esc(l.id)}/documents/offer">Download Offer Letter</a>
      <a class="btn secondary small" href="/api/od/${esc(l.id)}/documents/permission">Download HOD Permission Letter</a>
    </div></div>`;
}

export function renderOd() {
  $('#main').innerHTML = heading('Apply for OD', 'Apply after completing college formalities and obtaining both letters.') + `
    <div class="card form-card"><p><a href="/apply-leave.html">Apply for ordinary leave instead</a></p>
    <form id="od-form">${errorBox()}
      <div class="field"><label for="od-reason">OD Reason</label>
        <select id="od-reason" name="reason" required>
          <option value="">Choose a reason</option><option>Internship</option>
          <option>Industrial visit</option><option>Competition</option>
          <option>Conference / Workshop</option><option>Other official duty</option>
        </select></div>
      <div class="field"><label for="od-organisation">Organisation / Event Name</label>
        <input id="od-organisation" name="organisation" required minlength="2" maxlength="160"></div>
      <div class="form-grid">
        <div class="field"><label for="od-from">From Date</label>
          <input id="od-from" name="from_date" type="date" required></div>
        <div class="field"><label for="od-to">To Date</label>
          <input id="od-to" name="to_date" type="date" required></div>
      </div>
      <div id="od-days" class="info-box">Select dates to calculate total OD days.</div>
      <div class="field"><label for="od-description">OD Details</label>
        <textarea id="od-description" name="description" required minlength="5" maxlength="2000"></textarea></div>
      <div class="field"><label for="offer-letter">Offer / Invitation Letter</label>
        <input id="offer-letter" name="offer_letter" type="file" accept=".pdf,.jpg,.jpeg,.png" required></div>
      <div class="field"><label for="permission-letter">HOD Permission Letter</label>
        <input id="permission-letter" name="permission_letter" type="file" accept=".pdf,.jpg,.jpeg,.png" required></div>
      <p>PDF, JPG or PNG. Maximum 2 MB per letter.</p>
      <p><label><input type="checkbox" name="formalities_confirmed" value="yes" required>
        I have completed the required college formalities and obtained permission before applying.</label></p>
      <button class="btn" type="submit">Submit OD Application</button>
    </form></div>`;
  const from = $('#od-from'), to = $('#od-to');
  if (!state.config.allowPast) from.min = to.min = state.config.today;
  const update = () => {
    to.min = from.value || (state.config.allowPast ? '' : state.config.today);
    const days = Math.round((Date.parse(to.value) - Date.parse(from.value)) / 86400000) + 1;
    $('#od-days').textContent = Number.isFinite(days) && days > 0
      ? `Total OD: ${days} calendar day(s). Both dates included. Maximum ${state.config.maxLeaveDays} days.`
      : 'Select valid From and To dates.';
  };
  from.onchange = to.onchange = update;
  bindForm($('#od-form'), async () => {
    const form = new FormData($('#od-form'));
    for (const key of ['offer_letter', 'permission_letter']) {
      const file = form.get(key);
      if (!file || !file.size || file.size > 2 * 1024 * 1024)
        throw new Error('Upload both letters, maximum 2 MB each.');
    }
    const response = await api('/od', { method: 'POST', form });
    sessionStorage.setItem('college-flash', response.message);
    location.href = '/leave-history.html';
  });
}
