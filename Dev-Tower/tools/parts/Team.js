constructor(props) { super(props); this.state = { ws: 'atlas', confirm: null, removed: [], inviting: false, email: '', role: 'Developer', invited: [] }; }
renderVals() {
  const s = this.state;
  const full = !!this.props.seatsFull;
  const W = [
    { id: 'personal', ini: 'M', name: 'Personal', meta: '6 projects · just you', kind: 'YOURS' },
    { id: 'atlas', ini: 'A', name: 'Atlas Clinic', meta: '2 projects · 3 people', kind: 'CLIENT' },
    { id: 'nour', ini: 'N', name: 'Nour Bakery', meta: '1 project · 2 people', kind: 'CLIENT' }
  ];
  const cur = W.find((w) => w.id === s.ws);
  const base = {
    personal: [{ id: 'me', ini: 'MD', name: 'Mahmoud (you)', email: 'mahmoud@hey.dev', role: 'Owner', sec: 'Passkey + 2FA', seen: 'now' }],
    atlas: [
      { id: 'me', ini: 'MD', name: 'Mahmoud (you)', email: 'mahmoud@hey.dev', role: 'Owner', sec: 'Passkey + 2FA', seen: 'now' },
      { id: 'sara', ini: 'SH', name: 'Sara Haddad', email: 'sara@studio.dev', role: 'Developer', sec: 'Passkey + 2FA', seen: '2 h ago' },
      { id: 'lina', ini: 'LK', name: 'Dr. Lina Khoury', email: 'lina@atlasclinic.com', role: 'Client viewer', sec: 'Passkey + 2FA', seen: 'Dec 2' },
      { id: 'omar', ini: 'OS', name: 'Omar Saleh', email: 'omar@freelance.dev', role: 'Developer', sec: 'Invite pending · 6 days left', seen: '—', pending: true }
    ],
    nour: [
      { id: 'me', ini: 'MD', name: 'Mahmoud (you)', email: 'mahmoud@hey.dev', role: 'Owner', sec: 'Passkey + 2FA', seen: 'now' },
      { id: 'rana', ini: 'RN', name: 'Rana Nasser', email: 'rana@nourbakery.ps', role: 'Client viewer', sec: 'Passkey + 2FA', seen: 'Nov 28' }
    ]
  };
  const extra = s.invited.filter((i) => i.ws === s.ws).map((i, n) => ({ id: 'inv' + n, ini: i.email.slice(0, 2).toUpperCase(), name: i.email, email: 'Invite sent just now', role: i.role, sec: 'Invite pending · 7 days left', seen: '—', pending: true }));
  const list = [...base[s.ws], ...extra].filter((m) => !s.removed.includes(s.ws + ':' + m.id));
  const roleCls = { Owner: 'dt-badge-beacon', Admin: 'dt-badge-vault', Developer: '', 'Client viewer': 'dt-badge-plain' };
  const roleHelp = { Admin: 'Everything except billing and deleting the workspace.', Developer: 'Works on projects. Reveals and restores need their own step-up.', 'Client viewer': 'Sees status and proof reports. Never sees key names or values. No seat used.' };
  const Y = (label) => ({ mark: '✓', cls: 'c-ok', label: 'Yes' }), N = { mark: '—', cls: 'c-subtle', label: 'No' }, S = { mark: 'step-up', cls: 'c-vault', label: 'Yes, with step-up' };
  const P = [
    ['See status, map and alerts', [Y(), Y(), Y(), Y()]],
    ['See env key names', [Y(), Y(), Y(), N]],
    ['Reveal secret values', [S, S, S, N]],
    ['Restore a backup', [S, S, S, N]],
    ['Download proof reports', [Y(), Y(), Y(), Y()]],
    ['Invite and remove members', [S, S, N, N]],
    ['Billing, delete workspace', [S, N, N, N]]
  ];
  return {
    wss: W.map((w) => ({ ...w, sel: w.id === s.ws ? 'true' : 'false', border: w.id === s.ws ? 'var(--beacon)' : 'var(--line)', bg: w.id === s.ws ? 'var(--beacon-soft)' : 'transparent', pick: () => this.setState({ ws: w.id, confirm: null }) })),
    wsName: cur.name, full,
    seats: full ? '3 of 3 seats' : (s.ws === 'personal' ? '1 of 3 seats' : '2 of 3 seats'),
    inviteLabel: full ? 'Invite client viewer' : 'Invite', inviteCls: full ? '' : 'dt-btn-primary',
    openInvite: () => this.setState({ inviting: true, role: full ? 'Client viewer' : 'Developer', email: '' }),
    members: list.map((m) => ({ ...m, roleCls: roleCls[m.role] || '', secCls: m.pending ? 'c-warn' : 'c-muted', canAct: m.role !== 'Owner', action: m.pending ? 'Cancel invite' : 'Remove',
      idle: s.confirm !== m.id, confirm: s.confirm === m.id, ask: () => this.setState({ confirm: m.id }), cancel: () => this.setState({ confirm: null }),
      remove: () => this.setState({ removed: [...s.removed, s.ws + ':' + m.id], confirm: null }) })),
    roleCols: ['Owner', 'Admin', 'Developer', 'Client viewer'],
    perms: P.map(([what, cells]) => ({ what, cells })),
    inviting: s.inviting, email: s.email, onEmail: (e) => this.setState({ email: e.target.value }),
    roles: ['Admin', 'Developer', 'Client viewer'].map((r) => ({ label: r, sel: s.role === r ? 'true' : 'false', cls: s.role === r ? 'dt-btn-primary' : '', pick: () => this.setState({ role: r }) })),
    roleHelp: roleHelp[s.role], cantSend: !/^\S+@\S+\.\S+$/.test(s.email),
    closeInvite: () => this.setState({ inviting: false }),
    sendInvite: () => this.setState({ inviting: false, invited: [...s.invited, { ws: s.ws, email: s.email, role: s.role }] })
  };
}
