constructor(props) { super(props); this.state = { k: 'Not found' }; }
renderVals() {
  const K = {
    'Not found': ['404', 'That page doesn’t exist', 'The project may have been removed, or the link is from an older scan.', 'Go to Command Center', 'Web-CommandCenter.dc.html', false],
    'Session expired': ['401', 'Your session ended', 'For security, sessions end after 12 hours or when your Passkey changes. Nothing you were doing was lost.', 'Sign in again', 'Auth-SignIn.dc.html', false],
    'Offline': ['—', 'You’re offline', 'Dev Tower can’t reach its servers. Your secrets stay encrypted; backups already scheduled still run.', 'Open Command Center', 'Web-CommandCenter.dc.html', true]
  };
  const k = K[this.state.k];
  return { kinds: Object.keys(K).map((label) => ({ label, on: this.state.k === label ? 'is-on' : '', pick: () => this.setState({ k: label }) })),
    code: k[0], title: k[1], body: k[2], cta: k[3], href: k[4], retry: k[5], ref: 'ref: req_7Hk2…91aQ · 2026-12-08 20:22 UTC' };
}
