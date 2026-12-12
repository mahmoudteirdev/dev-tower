constructor(props) { super(props); this.state = { at: 'start' }; }
renderVals() {
  const s = this.state;
  return {
    atStart: s.at === 'start', atTotp: s.at === 'totp', atBlocked: s.at === 'blocked', atDone: s.at === 'done',
        signIn: () => this.setState({ at: this.props.notEnrolled ? 'blocked' : 'totp' }),
    verify: () => this.setState({ at: 'done' }),
    reset: () => this.setState({ at: 'start' })
  };
}
