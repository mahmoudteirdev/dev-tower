constructor(props) { super(props); this.state = { def: 'Claude', adding: null, keys: { Claude: true, Gemini: false, OpenAI: true }, redacted: true }; }
renderVals() {
  const s = this.state;
  const meta = { Claude: ['Anthropic · claude-sonnet', 'sk-ant-'], Gemini: ['Google · gemini-pro', 'AIza'], OpenAI: ['OpenAI · gpt', 'sk-'] };
  const providers = Object.keys(meta).map((name) => {
    const has = s.keys[name], adding = s.adding === name;
    return { name, model: meta[name][0], prefix: meta[name][1], hasKey: has && !adding, adding, none: !has && !adding, aria: name + ' API key',
      badge: has ? 'dt-badge-ok' : '', status: has ? 'VERIFIED' : 'NOT SET', isDefault: s.def === name, cantDefault: !has,
      setDefault: () => this.setState({ def: name }),
      actLabel: adding ? 'Save key' : has ? 'Replace' : 'Add key',
      act: () => adding ? this.setState({ adding: null, keys: { ...s.keys, [name]: true } }) : this.setState({ adding: name }) };
  });
  const raw = 'Backup failed: could not connect to\npostgres://app:Xk29fLq@ep-cool-42.neon.tech/app\nGDRIVE_TOKEN=ya29.a0AfH6SMB…';
  const red = 'Backup failed: could not connect to\n[REDACTED:DATABASE_URL]\nGDRIVE_TOKEN=[REDACTED:GDRIVE_TOKEN]';
  return { providers, sample: s.redacted ? red : raw, sampleLabel: s.redacted ? 'Show original' : 'Show what the model sees', toggleSample: () => this.setState({ redacted: !s.redacted }) };
}
