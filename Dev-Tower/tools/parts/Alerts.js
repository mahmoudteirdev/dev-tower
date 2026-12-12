constructor(props) { super(props); this.state = { tab: 'Upcoming', snoozed: {} }; }
renderVals() {
  const s = this.state;
  const U = [
    ['5', 'days', 'SSL', 'acme.app', 'Certificate expires 2026-12-13', 'Auto-renew failed twice: the CNAME for www points to an old host.', 'Show DNS fix', 'Web-Project.dc.html', 'danger'],
    ['2', 'days', 'Database', 'blog-cms', 'Neon free project pauses when idle 7 days', 'No queries since 2026-12-03. Backups would fail like status-page’s.', 'Send keep-alive', 'Web-Graph.dc.html', 'warn'],
    ['19:40', 'UTC today', 'Quota', 'link-shortener', 'Upstash hits its daily command limit', '92% used at 14:10. Requests fail until 00:00 UTC.', 'Open Upstash ↗', '#upstash', 'warn'],
    ['21', 'days', 'Token', 'cursor · work', 'MCP token expires 2026-12-29', 'Used 140 times this week; the agent will start getting token_expired.', 'Renew', 'Web-MCP.dc.html', ''],
    ['21', 'days', 'Domain', 'mahmoud.dev', 'Renews 2026-12-29; card on file expires 12/26', 'The renewal charge will fail unless the card is updated first.', 'Open registrar ↗', '#registrar', '']
  ];
  const A = [
    ['now', '', 'Leak', 'shop-api', '.env.local committed and pushed', '2 keys exposed in 3 commits.', 'Respond', 'Web-LeakResponse.dc.html', 'danger'],
    ['now', '', 'Backup', 'status-page', 'Database unreachable for 2 runs', 'Supabase project paused.', 'View run', 'Web-BackupRun.dc.html', 'danger'],
    ['now', '', 'Shared host', 'ep-cool-42', 'Used by mahmoud-dev and blog-cms', 'A migration in one can break the other.', 'Open graph', 'Web-Graph.dc.html', 'danger']
  ];
  const R = [
    ['12-05', '', 'SSL', 'status.acme.app', 'Renewed after DNS fix', 'Warned 6 days ahead.', '', '', 'ok'],
    ['12-01', '', 'Token', 'antigravity', 'Renewed before expiry', 'Warned 14 days ahead.', '', '', 'ok']
  ];
  const map = (list, closed) => list.filter((x) => !s.snoozed[x[3] + x[4]]).map(([when, unit, kind, project, title, why, cta, href, tone]) => ({ when, unit, kind, project, title, why, cta, href, open: !closed, closed, closedLabel: 'RESOLVED',
    whenColor: tone === 'danger' ? 'color: var(--danger)' : tone === 'warn' ? 'color: var(--warn)' : tone === 'ok' ? 'color: var(--ok)' : '',
    border: tone === 'danger' ? 'border-color: var(--danger)' : '',
    snooze: () => this.setState({ snoozed: { ...s.snoozed, [project + title]: true } }) }));
  const lists = { Upcoming: map(U, false), Active: map(A, false), Resolved: map(R, true) };
  const items = lists[s.tab] || [];
  const ck = '<span class="c-ok">●</span>';
  return {
    tabs: ['Upcoming', 'Active', 'Resolved', 'Rules'].map((label) => ({ label, n: lists[label] ? String(lists[label].length) : '', on: s.tab === label ? 'is-active' : '', sel: s.tab === label ? 'true' : 'false', pick: () => this.setState({ tab: label }) })),
    items, empty: s.tab !== 'Rules' && items.length === 0, tUp: s.tab === 'Upcoming', tRules: s.tab === 'Rules', notRules: s.tab !== 'Rules',
    rules: [
      ['SSL certificates', '14 days before expiry', '●', '●', '●'], ['Free-tier pauses (Neon, Supabase)', '3 days before', '●', '●', '—'],
      ['Usage quotas', 'At 80% of a limit', '●', '●', '—'], ['MCP tokens', '7 days before expiry', '●', '—', '●'],
      ['Domains and cards', '30 days before renewal', '●', '—', '●'], ['Recovery Kit check', 'Every 90 days', '●', '●', '●']
    ].map(([what, when, web, push, mail]) => ({ what, when, web, push, mail }))
  };
}
