constructor(props) { super(props); this.state = { st: 'pending' }; }
renderVals() {
  const s = this.state;
  return { pending: s.st === 'pending', approved: s.st === 'ok', denied: s.st === 'no', approve: () => this.setState({ st: 'ok' }), deny: () => this.setState({ st: 'no' }) };
}
