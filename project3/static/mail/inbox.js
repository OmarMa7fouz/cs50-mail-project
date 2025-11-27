// SPA mail client logic per Harvard CS50W spec

let currentMailbox = 'inbox';
let lastListScrollY = 0;
const mailboxCache = new Map();

document.addEventListener('DOMContentLoaded', function () {
  // Buttons
  document.querySelector('#inbox').addEventListener('click', () => load_mailbox('inbox'));
  document.querySelector('#sent').addEventListener('click', () => load_mailbox('sent'));
  document.querySelector('#archived').addEventListener('click', () => load_mailbox('archive'));
  document.querySelector('#compose').addEventListener('click', () => compose_email());

  // Compose form submit and cancel
  const composeForm = document.querySelector('#compose-form');
  if (composeForm) {
    composeForm.addEventListener('submit', send_email);
  }
  const cancelBtn = document.querySelector('#compose-cancel');
  if (cancelBtn) {
    cancelBtn.addEventListener('click', () => load_mailbox(currentMailbox));
  }

  // Detail view controls
  const backBtn = document.querySelector('#back-to-mailbox');
  if (backBtn) backBtn.addEventListener('click', () => load_mailbox(currentMailbox));
  const replyBtn = document.querySelector('#reply');
  if (replyBtn) replyBtn.addEventListener('click', reply_email);
  const archiveBtn = document.querySelector('#archive');
  if (archiveBtn) archiveBtn.addEventListener('click', toggle_archive);

  // Load default mailbox
  load_mailbox('inbox');

  // Search, refresh, and mark-all-read controls
  const searchInput = document.querySelector('#search');
  if (searchInput) {
    searchInput.addEventListener('input', () => filter_list(searchInput.value));
  }
  const refreshBtn = document.querySelector('#refresh');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', () => {
      mailboxCache.delete(currentMailbox);
      load_mailbox(currentMailbox);
    });
  }
  const markAllBtn = document.querySelector('#mark-all-read');
  if (markAllBtn) {
    markAllBtn.addEventListener('click', mark_all_read);
  }
});

function show_flash(message, kind = 'info') {
  const el = document.querySelector('#flash');
  if (!el) return;
  el.textContent = message || '';
  el.className = `flash ${kind}`;
  if (message) setTimeout(() => (el.textContent = ''), 3000);
}

function show_view(viewId) {
  document.querySelectorAll('.view').forEach((v) => v.classList.add('hidden'));
  const target = document.querySelector(`#${viewId}`);
  if (target) target.classList.remove('hidden');
}

function compose_email(prefill = null) {
  show_view('compose-view');

  const recipients = document.querySelector('#compose-recipients');
  const subject = document.querySelector('#compose-subject');
  const body = document.querySelector('#compose-body');

  if (prefill) {
    recipients.value = prefill.recipients || '';
    subject.value = prefill.subject || '';
    body.value = prefill.body || '';
  } else {
    recipients.value = '';
    subject.value = '';
    body.value = '';
  }
}

function load_mailbox(mailbox) {
  currentMailbox = mailbox;

  // Restore scroll position if returning
  const list = document.querySelector('#emails-list');
  if (list) lastListScrollY = list.scrollTop;

  show_view('emails-view');
  const title = document.querySelector('#mailbox-title');
  if (title) title.textContent = mailbox.charAt(0).toUpperCase() + mailbox.slice(1);

  const container = document.querySelector('#emails-list');
  container.innerHTML = '';

  // skeletons
  for (let i = 0; i < 5; i++) {
    const sk = document.createElement('div');
    sk.className = 'skeleton-row';
    sk.innerHTML = `<div class="skeleton w-1"></div><div style="height:8px"></div><div class="skeleton w-2"></div>`;
    container.append(sk);
  }

  const fetchData = mailboxCache.has(mailbox)
    ? Promise.resolve(mailboxCache.get(mailbox))
    : fetch(`/emails/${mailbox}`).then((response) => response.json());

  fetchData
    .then((emails) => {
      if (!Array.isArray(emails)) {
        show_flash(emails?.error || 'Failed to load emails', 'error');
        return;
      }
      mailboxCache.set(mailbox, emails);

      container.innerHTML = '';
      if (emails.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'chip';
        empty.textContent = 'No emails to show';
        container.append(empty);
        return;
      }

      const frag = document.createDocumentFragment();
      for (const email of emails) {
        const row = document.createElement('div');
        row.className = `email-row ${email.read ? 'read' : ''}`;
        row.setAttribute('role', 'listitem');
        row.innerHTML = `
          <div class="email-row__from">${escape_html(email.sender)}</div>
          <div class="email-row__subject">${escape_html(email.subject || '(no subject)')}</div>
          <div class="email-row__time">${escape_html(email.timestamp)}
            ${currentMailbox !== 'sent' ? `<span class="email-row__quick"><button class="btn btn-link js-quick-archive" data-id="${email.id}" data-archived="${email.archived}">${email.archived ? 'Unarchive' : 'Archive'}</button></span>` : ''}
          </div>
        `;
        row.addEventListener('click', () => view_email(email.id));
        frag.append(row);
      }
      container.append(frag);

      // Update count badge
      const countEl = document.querySelector('#email-count');
      if (countEl) countEl.textContent = String(emails.length);

      // Restore scroll
      container.scrollTop = lastListScrollY;

      // Wire quick archive buttons without triggering row click
      container.querySelectorAll('.js-quick-archive').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const id = parseInt(btn.dataset.id, 10);
          const archived = String(btn.dataset.archived) === 'true';
          toggle_archive({ currentTarget: { dataset: { emailId: String(id), archived: String(archived) } } });
        });
      });
    })
    .catch(() => show_flash('Network error loading mailbox', 'error'));
}

function view_email(id) {
  show_view('email-view');

  // Clear old content
  set_detail({ sender: '', recipients: '', subject: '', timestamp: '', body: '' });
  document.querySelector('#archive').disabled = true;

  fetch(`/emails/${id}`)
    .then((response) => response.json())
    .then((email) => {
      if (!email || email.error) {
        show_flash(email?.error || 'Email not found', 'error');
        load_mailbox(currentMailbox);
        return;
      }

      // Populate details
      set_detail({
        sender: email.sender,
        recipients: (email.recipients || []).join(', '),
        subject: email.subject || '(no subject)',
        timestamp: email.timestamp,
        body: email.body || '',
      });

      const archiveBtn = document.querySelector('#archive');
      if (currentMailbox !== 'sent') {
        archiveBtn.textContent = email.archived ? 'Unarchive' : 'Archive';
        archiveBtn.dataset.emailId = String(email.id);
        archiveBtn.dataset.archived = String(email.archived);
        archiveBtn.disabled = false;
      } else {
        archiveBtn.textContent = '';
        archiveBtn.disabled = true;
      }

      const replyBtn = document.querySelector('#reply');
      replyBtn.dataset.emailId = String(email.id);
      replyBtn.dataset.sender = email.sender;
      replyBtn.dataset.subject = email.subject || '';
      replyBtn.dataset.timestamp = email.timestamp || '';
      replyBtn.dataset.body = email.body || '';

      // Mark as read
      if (!email.read) {
        fetch(`/emails/${email.id}`, {
          method: 'PUT',
          body: JSON.stringify({ read: true }),
        }).catch(() => {});
      }
    })
    .catch(() => show_flash('Network error loading email', 'error'));
}

function set_detail({ sender, recipients, subject, timestamp, body }) {
  document.querySelector('#detail-sender').textContent = sender;
  document.querySelector('#detail-recipients').textContent = recipients;
  document.querySelector('#detail-subject').textContent = subject;
  document.querySelector('#detail-timestamp').textContent = timestamp;
  document.querySelector('#detail-body').textContent = body;
}

function toggle_archive(e) {
  const btn = e.currentTarget;
  const id = parseInt(btn.dataset.emailId, 10);
  const archived = btn.dataset.archived === 'true';
  if (Number.isNaN(id)) return;

  fetch(`/emails/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ archived: !archived }),
  })
    .then(() => {
      // update caches
      for (const [box, items] of mailboxCache) {
        mailboxCache.set(
          box,
          (items || []).map((e) => (e.id === id ? { ...e, archived: !archived } : e))
        );
      }
      load_mailbox('inbox');
    })
    .catch(() => show_flash('Could not update archive state', 'error'));
}

function reply_email(e) {
  const btn = e.currentTarget;
  const sender = btn.dataset.sender || '';
  let subject = btn.dataset.subject || '';
  const timestamp = btn.dataset.timestamp || '';
  const body = btn.dataset.body || '';

  if (!subject.toLowerCase().startsWith('re: ')) {
    subject = `Re: ${subject}`;
  }

  compose_email({
    recipients: sender,
    subject,
    body: `\n\nOn ${timestamp} ${sender} wrote:\n${body}`,
  });
}

function send_email(event) {
  event.preventDefault();

  const recipients = document.querySelector('#compose-recipients').value.trim();
  const subject = document.querySelector('#compose-subject').value.trim();
  const body = document.querySelector('#compose-body').value;

  if (!recipients) {
    show_flash('Please provide at least one recipient', 'error');
    return;
  }

  fetch('/emails', {
    method: 'POST',
    body: JSON.stringify({ recipients, subject, body }),
  })
    .then((response) => response.json())
    .then((result) => {
      if (result && result.message) {
        show_flash('Email sent');
        mailboxCache.delete('sent');
        load_mailbox('sent');
      } else {
        show_flash(result?.error || 'Failed to send email', 'error');
      }
    })
    .catch(() => show_flash('Network error sending email', 'error'));
}

function filter_list(q) {
  q = (q || '').toLowerCase();
  const items = document.querySelectorAll('#emails-list .email-row');
  let visible = 0;
  items.forEach((row) => {
    const text = row.textContent.toLowerCase();
    const match = !q || text.includes(q);
    row.style.display = match ? '' : 'none';
    if (match) visible += 1;
  });
  const countEl = document.querySelector('#email-count');
  if (countEl) countEl.textContent = String(visible);
}

function mark_all_read() {
  const emails = mailboxCache.get(currentMailbox) || [];
  const unread = emails.filter((e) => !e.read);
  if (unread.length === 0) return;
  Promise.all(
    unread.map((e) => fetch(`/emails/${e.id}`, { method: 'PUT', body: JSON.stringify({ read: true }) }))
  )
    .then(() => {
      // update cache
      mailboxCache.set(
        currentMailbox,
        emails.map((e) => (e.read ? e : { ...e, read: true }))
      );
      load_mailbox(currentMailbox);
    })
    .catch(() => show_flash('Could not mark all as read', 'error'));
}

function escape_html(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}


