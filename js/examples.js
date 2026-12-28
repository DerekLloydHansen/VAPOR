// The worked examples from the VAPOR slides.
window.VAPOR = window.VAPOR || {};
{
  const V = VAPOR;
  // A short way to write a diagram down. Names are only used here to connect the parts.
  const build = (info, nodes, edges, steps, containers = []) => {
    const d = V.newDoc(info), ids = {};
    const ann = list => (list || []).map(a => { const [icon, text = ''] = a.split(':'); return { id: V.uid(), icon, size: icon === 'cia-triangle' ? 34 : 28, text, color: '' }; });
    for (const [key, icon, x, y, o = {}] of nodes) { ids[key] = V.uid(); d.nodes.push({ id: ids[key], icon, x, y, size: 64, label: o.label || '', text: o.text || '', color: '', ann: ann(o.ann) }); }
    for (const [key, from, to, o = {}] of edges) {
      ids[key] = V.uid();
      d.edges.push({ id: ids[key], from: ids[from], to: ids[to], both: !!o.both, dash: false, corner: !!o.corner, color: '', ...(o.bend ? { bend: o.bend } : {}) });
      for (const [icon, a, text = ''] of o.carry || []) d.nodes.push({ id: V.uid(), icon, on: ids[key], x: 0, y: 0, size: 44, label: '', text, color: '', ann: ann(a) });
    }
    d.steps = steps.map(([on, text, o = {}]) => ({ id: V.uid(), text, marks: [{ id: V.uid(), on: ids[on], ...o }] }));
    d.containers = containers.map(([x, y, w, h, label = '']) => ({ id: V.uid(), x, y, w, h, label, dash: false }));
    return d;
  };

  V.EXAMPLES = [
    ['SQL injection', () => build({
      title: 'SQL injection exfiltration', objective: 'Extract private customer info.', cia: ['C'], attackType: 'CAPEC-66: SQL Injection',
      description: 'An attacker wants to see private customer info. The attacker is aware that Company ABC has a vulnerability on their database, allowing for SQL injection. By exploiting this vulnerability, the attacker gains access to private customer data, breaching confidentiality.',
    }, [['db', 'database', 120, 200, { ann: ['vulnerable'] }], ['att', 'attacker', 480, 200]],
    [['a', 'att', 'db', { carry: [['custom-file', ['injection'], 'SQL']] }], ['b', 'db', 'att', { carry: [['file', ['pii', 'cia-triangle:C']]] }]],
    [['a', 'An attacker injects malicious SQL code into company ABC\'s vulnerable database.'], ['b', 'Private customer information is extracted and sent back to the attacker.']])],
    ['Social engineering', () => build({
      title: 'Social engineering scenario', objective: 'Take over Erica\'s account.', cia: ['C', 'I', 'A'], attackType: 'Social engineering',
      description: 'Anna wants to steal Erica\'s Meta account. She goes on Meta and browses her account, finding info about Erica and her closest friends. Using this information, she contacts her friends, pretending that she\'s Erica and has been locked out of her account. Under the guise of being Erica, Anna gains Erica\'s password, which she uses to modify posts and lock her out.',
    }, [['anna', 'attacker', 260, 110, { label: '' }], ['meta', 'webpage', 620, 110, { text: 'Meta', ann: ['cia-triangle:CIA'] }], ['ben', 'user', 110, 380, { text: 'B', ann: ['user-error'] }], ['charlie', 'user', 420, 380, { text: 'C', ann: ['user-error'] }]],
    [['one', 'anna', 'meta', { both: true, carry: [['investigate', []], ['pii', []]] }], ['five', 'anna', 'meta', { both: true, carry: [['password', []]] }], ['two', 'anna', 'ben', { carry: [['smartphone', ['disguised']]] }], ['three', 'ben', 'charlie'], ['four', 'charlie', 'anna', { carry: [['smartphone', ['password']]] }]],
    [['one', 'Anna OSINTs Erica\'s Meta profile, finding info about her and her close friend, Ben.'], ['two', 'Anna contacts Ben via a "friend\'s" phone, pretending she is Erica and has been locked out of her account.'], ['three', 'Ben falls for the message, telling Erica\'s brother, Charlie, to send the password to Erica.'], ['four', 'Charlie reads off Erica\'s password to Anna via the "friend\'s" phone number in plaintext.'], ['five', 'Anna can log into Erica\'s account, tamper, and lock her out.']])],
    ['Trojan horse', () => build({
      title: 'Trojan horse scenario', objective: 'Steal personal information and passwords.', cia: ['C'], attackType: 'Trojan',
      description: 'An individual downloads a Minecraft plugin from an attacker\'s website disguised as a legitimate download website. The plugin contains hidden malicious code (i.e., a trojan) that installs a keylogger and reports all keystrokes back to the attacker who runs the disguised website, leading to compromised passwords and credentials.',
    }, [['user', 'user', 120, 150, { ann: ['user-error'] }], ['pc', 'computer', 120, 230, { ann: ['malicious', 'monitored'] }], ['att', 'attacker', 560, 150], ['site', 'webpage', 560, 230, { ann: ['disguised'] }]],
    [['a', 'user', 'att', { both: true, carry: [['software', ['trojan']]] }], ['b', 'pc', 'site', { carry: [['password', ['cia-triangle:C', 'pii']]], }]],
    [['a', 'The user downloads and installs a Minecraft plugin from a disguised site hosting a malicious version with a keylogger.'], ['b', 'Keystroke data is sent to the attacker from the keylogger.']])],
    ['Brute force', () => build({
      title: 'Brute force', objective: 'Take over an account.', cia: ['C', 'I', 'A'], attackType: 'CAPEC-49: Password Brute Forcing',
      description: 'A company has exposed API endpoints that allow for login to their service. The endpoint allows for infinite attempts from the same IP address with no delay between requests. A malicious actor discovers this, looks on the internet for information about the target, creates a word list to run against the login, and after a couple of hours of running scripts gains access to the account.',
    }, [['srv', 'server', 190, 110, { label: 'Public server', ann: ['monitored'] }], ['db', 'database', 600, 110], ['att', 'attacker', 190, 380, { ann: ['cia-triangle:CIA'] }], ['api', 'server', 600, 380, { label: 'Login server', ann: ['vulnerable'] }]],
    [['one', 'att', 'srv'], ['two', 'srv', 'db', { both: true }], ['four', 'att', 'api', { carry: [['password', ['ad-nauseam']]] }], ['six', 'api', 'att', { carry: [['token', []]] }]],
    [['one', 'The attacker reaches out to a public server for information about the target (OSINT).'], ['two', 'The server gets the data and returns information about the target.'], ['att', 'The attacker generates a word list of possible passwords and variations.'], ['four', 'The attacker runs all possible passwords, starting with likely ones given the PII.'], ['api', 'One of the passwords is the correct password.', { dx: 90, dy: 0 }], ['six', 'The server passes back an auth token for the target.'], ['att', 'The attacker changes the password, the linked email and other information, gaining control of the account.']],
    [[30, 40, 700, 170, 'Finding the target'], [30, 270, 700, 220, 'Breaking in']])],
  ];
}
