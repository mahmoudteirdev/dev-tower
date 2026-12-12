constructor(props) { super(props); this.state = { tab: 'MCP hub', scopes: { 'topology:read': true, 'db.links:read': true, 'env.keys:read': false, 'backups:read': true }, exp: '30 days', client: 'Claude', asking: false, token: false, confirm: null, revoked: [] }; }
renderVals() {
  const s = this.state;
  const help = { 'topology:read': 'Projects, hosts, services', 'db.links:read': 'Which project uses which DB', 'env.keys:read': 'Key names and drift, no values', 'backups:read': 'Runs, hashes, status' };
  const on = Object.keys(s.scopes).filter((k) => s.scopes[k]);
  const cmd = { Claude: 'claude_desktop_config.json', Antigravity: 'antigravity/mcp.json', Cursor: '.cursor/mcp.json' }[s.client];
  const config = `// ${cmd}\n{\n  "mcpServers": {\n    "dev-tower": {\n      "command": "npx",\n      "args": ["-y", "@devtower/mcp"],\n      "env": { "DT_MCP_TOKEN": "\${DT_MCP_TOKEN}" }\n    }\n  }\n}`;
  const devices = [
    { id: 'iphone', name: 'iPhone 15 Pro', kind: 'Mobile · paired', seen: '12 min ago', action: 'Revoke' },
    { id: 'cli', name: 'dt CLI · MacBook', kind: 'CLI session', seen: '1 h ago', action: 'Revoke' },
    { id: 'web', name: 'Chrome · MacBook', kind: 'This session', seen: 'now', action: 'Sign out' }
  ].filter((d) => !s.revoked.includes(d.id)).map((d) => ({ ...d, confirm: s.confirm === d.id, idle: s.confirm !== d.id,
    ask: () => this.setState({ confirm: d.id }), cancel: () => this.setState({ confirm: null }),
    revoke: () => this.setState({ revoked: [...s.revoked, d.id], confirm: null }) }));
  const mcp = s.tab === 'MCP hub';
  return {
    heading: mcp ? 'MCP server hub' : 'Security settings',
    sub: mcp ? 'Let Claude, Antigravity and Cursor read your topology safely' : 'Passkeys, 2FA, recovery codes and devices',
    tabs: ['MCP hub', 'Security'].map((label) => ({ label, on: s.tab === label ? 'is-active' : '', sel: s.tab === label ? 'true' : 'false', pick: () => this.setState({ tab: label }) })),
    tMcp: mcp, tSec: !mcp,
    scopes: Object.keys(s.scopes).map((id) => ({ id, help: help[id], on: s.scopes[id], toggle: () => this.setState({ scopes: { ...s.scopes, [id]: !s.scopes[id] } }) })),
    expiry: ['7 days', '30 days', '90 days'].map((label) => ({ label, on: s.exp === label ? 'is-on' : '', pick: () => this.setState({ exp: label }) })),
    clients: ['Claude', 'Antigravity', 'Cursor'].map((label) => ({ label, on: s.client === label ? 'is-on' : '', pick: () => this.setState({ client: label }) })),
    config, tokenScopes: on.length + ' scopes · ' + s.exp,
    noToken: !s.token, hasToken: s.token, asking: s.asking,
    ask: () => this.setState({ asking: true }), cancel: () => this.setState({ asking: false }), mint: () => this.setState({ asking: false, token: true }),
    audit: [
      { t: '15:31:02', c: 'Claude', tool: 'backup.status', args: 'project=shop-api', ret: 'status, hashes', b: 'OK', bc: 'dt-badge-ok' },
      { t: '15:30:47', c: 'Claude', tool: 'topology.get', args: '—', ret: '6 projects, 9 DBs', b: 'OK', bc: 'dt-badge-ok' },
      { t: '14:58:10', c: 'Cursor', tool: 'env.diff', args: 'project=mahmoud-dev', ret: '—', b: 'DENIED · SCOPE', bc: 'dt-badge-danger' },
      { t: '14:12:33', c: 'Cursor', tool: 'db.links', args: 'host=ep-cool-42', ret: '2 projects', b: 'OK', bc: 'dt-badge-ok' },
      { t: '09:02:19', c: 'Antigravity', tool: 'topology.get', args: '—', ret: '6 projects', b: 'OK', bc: 'dt-badge-ok' }
    ],
    devices, hasDevices: devices.length > 0
  };
}
