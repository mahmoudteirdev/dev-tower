renderVals() {
  const lvl = this.props.privacy || 'Project name';
  const N = {
    'Project name': [['Leak · shop-api', 'Open Dev Tower to see what leaked.', 'now'], ['Backup failed · status-page', 'Tonight’s backup didn’t finish.', '2:01'], ['Coming up · acme.app', 'SSL certificate expires in 5 days.', '9:00'], ['Backups verified', '13 of 14 projects backed up tonight.', '2:30']],
    'Hidden': [['Dev Tower', 'Something needs your attention.', 'now'], ['Dev Tower', 'A backup needs attention.', '2:01'], ['Dev Tower', 'Something is coming up.', '9:00'], ['Dev Tower', 'Nightly backups finished.', '2:30']]
  };
  return { notes: N[lvl].map(([title, body, when]) => ({ title, body, when })) };
}
