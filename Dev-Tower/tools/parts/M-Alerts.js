constructor(props) { super(props); this.state = { tab: 'Upcoming' }; }
renderVals() {
  const s = this.state;
  const D = {
    Upcoming: [
      { when: '5 d', whenCls: 'c-danger', title: 'SSL expires · acme.app', body: 'Auto-renew failed twice at Cloudflare', href: 'Web-Alerts.dc.html' },
      { when: '9 d', whenCls: 'c-warn', title: 'Neon storage full · ep-cool-42', body: '82% used, growing 2% a day', href: 'Web-Costs.dc.html' },
      { when: '5 d', whenCls: 'c-warn', title: 'MCP token expires · cursor-laptop', body: 'Renew it or the agent stops', href: 'Web-MCP.dc.html' },
      { when: '12 d', whenCls: 'c-muted', title: 'Domain renews · devtower-demo.com', body: '$12 on Dec 21', href: 'Web-Costs.dc.html' }
    ],
    Active: [
      { when: 'now', whenCls: 'c-danger', title: 'Leak · shop-api', body: '.env.local pushed in 3 commits', href: 'Mobile-Leak.dc.html' },
      { when: '7 h', whenCls: 'c-danger', title: 'Backup failed · shop-api', body: 'Google Drive upload · 403', href: 'Mobile-Incident.dc.html' },
      { when: '1 d', whenCls: 'c-warn', title: 'Drift · mahmoud-dev', body: '3 keys differ from preview', href: 'Mobile-Projects.dc.html' }
    ],
    Resolved: [
      { when: 'Dec 8', whenCls: 'c-ok', title: 'Restore drill passed · acme-prod', body: '18,402 rows match', href: 'Web-Backups.dc.html' },
      { when: 'Dec 6', whenCls: 'c-ok', title: 'Token renewed · ci-bot', body: 'Renewed by you from the web', href: 'Web-MCP.dc.html' }
    ]
  };
  return {
    tabs: Object.keys(D).map((label) => ({ label: `${label} · ${D[label].length}`, sel: s.tab === label ? 'true' : 'false', on: s.tab === label ? 'is-on' : '', pick: () => this.setState({ tab: label }) })),
    items: D[s.tab]
  };
}
