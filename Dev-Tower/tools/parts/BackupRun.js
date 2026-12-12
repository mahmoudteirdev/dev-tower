constructor(props) { super(props); this.state = { retried: false }; }
renderVals() {
  const both = this.props.failure === 'Both destinations failed';
  const P = both ? [['dump', 'is-done'], ['gzip', 'is-done'], ['AES-256-GCM', 'is-done'], ['SHA-256', 'is-done'], ['AWS S3 ✕', 'is-failed'], ['Google Drive ✕', 'is-failed']]
                 : [['connect ✕', 'is-failed'], ['dump', ''], ['gzip', ''], ['AES-256-GCM', ''], ['upload', '']];
  const D = both ? {
    run: '#416', project: 'shop-api', when: '2026-12-08 02:00 UTC · 3.1 GiB', sev: 'CRITICAL', sevCls: 'dt-badge-danger',
    what: 'The dump was encrypted, but neither destination accepted it: AWS S3 rejected the access key and Google Drive access had expired. You have no off-site copy from tonight.',
    log: '02:03:11 encrypt ok · sha256:c41e…7a3f\n02:03:14 s3 PUT 403 InvalidAccessKeyId [REDACTED:AWS_ACCESS_KEY_ID]\n02:03:15 drive upload 401 token expired [REDACTED:GDRIVE_TOKEN]\n02:03:15 kept local encrypted copy · 24 h',
    checksTitle: 'Fix one destination, then retry',
    checks: [['Replace AWS S3 keys', 'The key may have been rotated or deleted in AWS IAM.', 'Web-Storage.dc.html', 'Open storage'], ['Reconnect Google Drive', 'Access expired on 2026-12-07.', 'Web-Storage.dc.html', 'Reconnect'], ['Retry uploads', 'Uses the kept copy; no new dump needed.', '#retry', 'Retry']]
  } : {
    run: '#415', project: 'status-page', when: '2026-12-08 02:00 UTC · second failure in a row', sev: 'FAILED', sevCls: 'dt-badge-danger',
    what: 'Dev Tower couldn’t connect to the Supabase database, so nothing was dumped. The last good backup is from 2026-12-06.',
    log: '02:00:02 resolve [REDACTED:SUPABASE_HOST] ok\n02:00:32 connect :5432 ETIMEDOUT after 30 s\n02:01:02 retry 1/2 ETIMEDOUT\n02:01:32 retry 2/2 ETIMEDOUT · run failed',
    checksTitle: 'Most likely causes',
    checks: [['Is the project paused?', 'Supabase pauses inactive free projects. Restore it in the Supabase dashboard.', 'Web-Graph.dc.html', 'See host'], ['Did the password change?', 'Compare DATABASE_URL across environments.', 'Web-Project.dc.html', 'Env matrix'], ['Is the IP allowed?', 'If you use network restrictions, allow Dev Tower’s backup IPs.', '#ips', 'Copy IPs']]
  };
  return {
    ...D, bothFailed: both, retried: this.state.retried,
    pipe: P.map(([label, cls], i) => ({ label, cls, sep: i < P.length - 1 ? '→' : '' })),
    checks: D.checks.map(([t, d, href, cta], i) => ({ n: String(i + 1), t, d, href, cta })),
    retryLabel: this.state.retried ? 'Retry queued' : 'Retry now', retry: () => this.setState({ retried: true })
  };
}
