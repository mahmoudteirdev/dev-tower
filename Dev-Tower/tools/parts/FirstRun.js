constructor(props) { super(props); this.state = { copied: null, found: false }; }
renderVals() {
  const s = this.state;
  const S = [
    ['Install the CLI', 'Node 20+. Works on macOS, Linux and Windows.', 'npm install -g @devtower/cli'],
    ['Sign the CLI in', 'Opens a browser to approve this device. Needs AAL2, which you have.', 'dt login'],
    ['Scan your projects folder', 'Reads package.json, .env*, prisma/schema.prisma, .vercel/project.json and wrangler.toml. Values are encrypted before upload.', 'dt scan ~/code']
  ];
  return {
    steps: S.map(([name, help, cmd], i) => ({ name, help, cmd, mark: s.found ? '✓' : String(i + 1), cls: s.found ? 'is-done' : i === 0 ? 'is-current' : '',
      badge: s.found ? 'dt-badge-ok' : '', state: s.found ? 'DONE' : 'TO DO', copyLabel: s.copied === i ? 'Copied' : 'Copy', copy: () => this.setState({ copied: i }) })),
    waiting: !s.found, found: s.found, simulate: () => this.setState({ found: true })
  };
}
