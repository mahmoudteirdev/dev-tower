constructor(props) { super(props); this.state = { step: 1, err: false, tried: false }; }
renderVals() {
  const s = this.state.step;
  const st = (n, help, curHelp, doneHelp) => s > n
    ? { cls: 'is-done', mark: '✓', help: doneHelp, badge: 'dt-badge-ok', label: 'VERIFIED' }
    : s === n ? { cls: 'is-current', mark: String(n), help: curHelp, badge: 'dt-badge-vault', label: 'CURRENT' }
    : { cls: '', mark: String(n), help, badge: '', label: 'LOCKED' };
  let seed = 7;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  const finder = (r, c) => { const f = (a, b) => r >= a && r < a + 7 && c >= b && c < b + 7; const inF = f(0, 0) || f(0, 14) || f(14, 0); if (!inF) return null; const lr = r % 14 === r ? r : r - 14, lc = c % 14 === c ? c : c - 14; const rr = r >= 14 ? r - 14 : r, cc = c >= 14 ? c - 14 : c; const edge = rr === 0 || rr === 6 || cc === 0 || cc === 6; const core = rr >= 2 && rr <= 4 && cc >= 2 && cc <= 4; return edge || core; };
  const qr = [];
  for (let r = 0; r < 21; r++) for (let c = 0; c < 21; c++) { const f = finder(r, c); qr.push((f === null ? rnd() > 0.52 : f) ? '#14171c' : '#ffffff'); }
  return {
    s1: st(1, '', 'Touch ID, Windows Hello or a security key.', 'MacBook Pro · just now'),
    s2: st(2, 'Authenticator app code.', 'Scan the QR, then enter the 6-digit code.', 'Authenticator linked'),
    s3: st(3, '10 single-use codes.', 'Save them somewhere safe.', 'Saved · 10 codes'),
    at1: s === 1, at2: s === 2, at3: s === 3, at4: s === 4,
    err: this.state.err, otpStyle: this.state.err ? '--line-control: var(--danger)' : '',
    qr,
    codes: ['7KQ2-M9XD', 'P4TR-2HVN', 'W8LC-6JQA', 'B3NZ-RT5E', 'H6YF-8KUP', 'D2SM-4WGX', 'Q9VA-1LCT', 'N5EJ-7RBY', 'F1XK-3PZH', 'U7GD-9MQS'],
    next: () => { if (s === 2 && this.props.demoWrongCode && !this.state.tried) { this.setState({ err: true, tried: true }); return; } this.setState({ step: Math.min(4, s + 1), err: false }); },
    fail: () => this.setState({ err: true }),
    reset: () => this.setState({ step: 1, err: false, tried: false })
  };
}
