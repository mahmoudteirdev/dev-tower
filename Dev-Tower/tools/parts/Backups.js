constructor(props) { super(props); this.state = { filter: 'All', drill: false, step: 1, snap: 0, target: 'scratch', typed: '' }; }
renderVals() {
  const s = this.state;
  const all = [
    { p: 'acme-prod', at: '4 min ago', size: '612 MiB', s3: 'VERIFIED', s3c: 'dt-badge-ok', dr: 'VERIFIED', drc: 'dt-badge-ok', sha: 'sha256:9f2c…e41a', v: 'VERIFIED', vc: 'dt-badge-ok' },
    { p: 'mahmoud-dev', at: '4 min ago', size: '1.4 GiB', s3: 'VERIFIED', s3c: 'dt-badge-ok', dr: 'VERIFIED', drc: 'dt-badge-ok', sha: 'sha256:2b7d…0c19', v: 'VERIFIED', vc: 'dt-badge-ok' },
    { p: 'shop-api', at: '02:00 UTC', size: '3.1 GiB', s3: 'VERIFIED', s3c: 'dt-badge-ok', dr: 'FAILED · 403', drc: 'dt-badge-danger', sha: 'sha256:c41e…7a3f', v: 'PARTIAL', vc: 'dt-badge-warn' },
    { p: 'blog-cms', at: '1 h ago', size: '220 MiB', s3: 'VERIFIED', s3c: 'dt-badge-ok', dr: 'VERIFIED', drc: 'dt-badge-ok', sha: 'sha256:51aa…e802', v: 'VERIFIED', vc: 'dt-badge-ok' },
    { p: 'link-shortener', at: '6 h ago', size: '12 MiB', s3: 'VERIFIED', s3c: 'dt-badge-ok', dr: 'SKIPPED', drc: '', sha: 'sha256:0e93…4d6b', v: 'VERIFIED', vc: 'dt-badge-ok' },
    { p: 'status-page', at: '2026-12-06 02:00 UTC', size: '240 MiB', s3: 'VERIFIED', s3c: 'dt-badge-ok', dr: 'VERIFIED', drc: 'dt-badge-ok', sha: 'sha256:7fd0…19be', v: 'STALE', vc: 'dt-badge-warn' }
  ];
  const rows = all.map((r, i) => ({ ...r, drill: () => this.setState({ drill: true, step: 1, snap: i, typed: '', target: 'scratch' }) }))
    .filter((r) => s.filter === 'All' || (s.filter === 'Needs attention' ? r.v !== 'VERIFIED' : r.v === 'FAILED'));
  const snap = all[s.snap];
  const prod = s.target === 'production';
  const nameOk = !prod || s.typed === snap.p;
  const labels = { 1: 'Continue', 2: 'Continue', 3: '' };
  return {
    rows, hasRows: rows.length > 0, noRows: rows.length === 0,
    filters: ['All', 'Needs attention', 'Failed'].map((label) => ({ label, on: s.filter === label ? 'is-on' : '', pick: () => this.setState({ filter: label }) })),
    drill: s.drill, step: String(s.step), snap,
    s1: s.step === 1, s2: s.step === 2, s3: s.step === 3, s4: s.step === 4,
    targets: [
      { id: 'scratch', label: 'Scratch branch (recommended)', help: 'A temporary Neon branch. Production is untouched.' },
      { id: 'production', label: 'Production database', help: 'Replaces live data. Use only for a real incident.' }
    ].map((t) => ({ ...t, sel: s.target === t.id ? 'true' : 'false', border: s.target === t.id ? (t.id === 'production' ? 'var(--danger)' : 'var(--beacon)') : 'var(--line)', pick: () => this.setState({ target: t.id }) })),
    targetName: prod ? 'production' : 'a scratch branch',
    confirmCls: prod ? 'dt-alert-danger' : 'dt-alert-warn',
    confirmTitle: prod ? 'This replaces the current data' : 'Drill into a scratch branch',
    confirmBody: prod ? `Restore ${snap.p} from the ${snap.at} backup? This replaces the current production data.` : `Restore ${snap.p} from the ${snap.at} backup into a temporary branch and compare checksums.`,
    needName: prod, typed: s.typed, onType: (e) => this.setState({ typed: e.target.value }),
    showNext: s.step < 3,
    nextLabel: labels[s.step] || '',
    nextCls: s.step === 2 && prod ? 'dt-btn-danger' : 'dt-btn-primary',
    nextDisabled: s.step === 2 && !nameOk,
    cancelLabel: s.step === 4 ? 'Done' : 'Cancel',
    next: () => this.setState({ step: Math.min(4, s.step + 1) }),
    openDrill: () => this.setState({ drill: true, step: 1, snap: 0, typed: '', target: 'scratch' }),
    closeDrill: () => this.setState({ drill: false })
  };
}
