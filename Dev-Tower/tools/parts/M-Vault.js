constructor(props) { super(props); this.state = { stage: 'face', env: 'Production', copied: null, secs: 30 }; }
componentWillUnmount() { clearInterval(this.t); }
renderVals() {
  const s = this.state;
  const K = { Production: ['DATABASE_URL', 'DIRECT_URL', 'STRIPE_SECRET_KEY', 'CLERK_SECRET_KEY', 'SENTRY_AUTH_TOKEN'], Preview: ['DATABASE_URL', 'STRIPE_SECRET_KEY', 'CLERK_SECRET_KEY'], Local: ['DATABASE_URL', 'STRIPE_SECRET_KEY'] };
  const locked = s.stage !== 'open';
  const keys = K[s.env].map((key) => {
    const isCopied = s.copied === key;
    return { key, label: isCopied ? s.secs + ' s' : 'Copy', btn: isCopied ? 'dt-btn-vault' : '', aria: 'Copy ' + key,
      copy: () => {
        clearInterval(this.t);
        this.setState({ copied: key, secs: 30 });
        this.t = setInterval(() => { const n = this.state.secs - 1; if (n <= 0) { clearInterval(this.t); this.setState({ copied: null, secs: 30 }); } else this.setState({ secs: n }); }, 1000);
      } };
  });
  return {
    locked, needFace: s.stage === 'face', needTotp: s.stage === 'totp',
    lockBadge: locked ? 'dt-badge-vault' : 'dt-badge-ok', lockLabel: locked ? 'LOCKED' : 'UNLOCKED · 5 MIN',
    face: () => this.setState({ stage: 'totp' }), unlock: () => this.setState({ stage: 'open' }),
    envs: ['Production', 'Preview', 'Local'].map((label) => ({ label, on: s.env === label ? 'is-on' : '', pick: () => this.setState({ env: label }) })),
    keys, toast: !!s.copied, copied: s.copied || '', secs: s.secs
  };
}
