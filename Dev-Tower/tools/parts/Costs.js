constructor(props) { super(props); this.state = { budget: '60' }; }
renderVals() {
  const b = Math.max(0, parseInt(this.state.budget, 10) || 0);
  const M = [['Jul', 28], ['Aug', 30], ['Sep', 36], ['Oct', 41], ['Nov', 45], ['Dec', 47]];
  const top = Math.max(70, b + 10);
  const P = [['Vercel', 'Pro plan', 20], ['Cloudflare', 'R2 storage', 10], ['Upstash', 'Redis, pay as you go', 9], ['Domains', '4 domains, yearly ÷ 12', 8], ['Neon', 'Free tier', 0, '82% of free storage used: about 9 days left'], ['Resend', 'Free tier', 0]];
  return {
    budget: this.state.budget, onBudget: (e) => this.setState({ budget: e.target.value.replace(/[^0-9]/g, '') }),
    budgetShown: b ? '$' + b : 'Off', budgetHint: b ? (47 > b ? 'Projected is over budget' : `$${b - 47} of headroom left`) : 'Set one below',
    budgetPct: String(Math.min(100, (b / top) * 100)),
    months: M.map(([label, v], i) => ({ label, v: '$' + v, h: String((v / top) * 100), style: i === 5 ? 'background: repeating-linear-gradient(135deg, var(--beacon) 0 6px, var(--beacon-soft) 6px 12px)' : 'background: var(--beacon)' })),
    providers: P.map(([name, what, v, note]) => ({ name, what, amt: '$' + v, pct: String((v / 20) * 100), hasNote: !!note, note: note || '' })),
    projects: [
      { name: 'Account-wide', what: 'Vercel Pro, domains', amt: '$28', idle: false },
      { name: 'blog-cms', what: 'Upstash Redis, R2 bucket', amt: '$19', idle: true },
      { name: 'shop-api', what: 'Within Vercel Pro and Neon free', amt: '$0', idle: false },
      { name: 'mahmoud-dev', what: 'Within Vercel Pro and Neon free', amt: '$0', idle: false }
    ],
    tips: [
      { title: 'blog-cms costs $19 a month and nobody visits it', body: 'Shut it down properly: final backup, keys revoked, then delete.', cta: 'Shut down', href: 'Web-Sunset.dc.html' },
      { title: 'old-portfolio.dev renews Jan 4 for $14', body: 'No DNS queries in 90 days. Turn off auto-renew at your registrar if you don’t need it.', cta: 'See domain', href: 'Web-Alerts.dc.html' },
      { title: 'Neon free storage runs out in about 9 days', body: 'mahmoud-dev and blog-cms share ep-cool-42. Upgrading costs $19 a month; trimming old rows might be enough.', cta: 'See database', href: 'Web-Graph.dc.html' }
    ]
  };
}
