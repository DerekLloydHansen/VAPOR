// When to use each icon. "use" is shown in the app, "find" feeds the search,
// "not" explains the icons people are most likely to confuse it with.
// Edit this file to change the advice; nothing else depends on the wording.
window.VAPOR = window.VAPOR || {};
{
  const G = {
    'user': ['A person who is a target, a victim or a bystander.', 'person victim target employee customer individual human people client staff admin', 'Use Attacker for the adversary and Protector for a defender.'],
    'protector': ['A person or team who defends the system.', 'defender blue team security admin guard analyst police incident response soc it department', ''],
    'attacker': ['The adversary. Every diagram needs one.', 'hacker adversary threat actor criminal malicious insider red team spy thief', 'If one attacker acts twice, use one icon with two arrows.'],
    'bot': ['One automated program that acts by itself.', 'robot script automated crawler scraper chatbot ai agent service api automation', 'Use Botnet for many hijacked machines working together.'],
    'botnet': ['Many hijacked machines controlled together.', 'zombie zombies army mirai ddos hijacked devices swarm command and control c2', 'Use Bot for a single automated program.'],
    'cloud': ['A cloud service or the internet at large.', 'aws azure gcp internet hosted saas online storage network web', 'Use Server when the machine itself matters.'],
    'computer': ['A laptop, desktop or workstation.', 'laptop desktop pc workstation endpoint host machine device terminal', 'Use Server for a machine that serves others.'],
    'cookie': ['A browser cookie, such as a session cookie.', 'session browser tracking xsrf csrf xss hijack', 'Use Token for an auth or API token that is not a cookie.'],
    'database': ['Stored, structured records.', 'sql data store records table warehouse customer data storage', 'Use Directory for folders and Memory (disk) for a physical drive.'],
    'memory-ram': ['Working memory: the heap, the stack or a buffer.', 'ram heap stack buffer overflow volatile address pointer', 'Use Memory (disk) for lasting storage.'],
    'memory-disk': ['Lasting storage, such as a hard drive.', 'hard drive disk storage hdd ssd backup persistent volume', 'Use Memory (RAM) for a buffer or heap.'],
    'firewall': ['A firewall or another filter on traffic.', 'filter waf block network rules acl perimeter', 'Use Shielded to say an object is protected in general.'],
    'custom-file': ['A file or code whose type matters. Type a short label inside it, such as SQL or JS.', 'sql js script code payload query html xml php python pdf document exe executable attachment command', 'Use File when the type does not matter.'],
    'file': ['Any file or piece of code whose type does not matter.', 'document code source data generic attachment', 'Use Custom File to name the type.'],
    'hub': ['A network hub, which repeats traffic to every port.', 'network repeater lan broadcast', 'Use Switch if traffic goes to one port, and Router between networks.'],
    'switch': ['A network switch, which forwards traffic to the right port.', 'network lan mac arp vlan layer 2', 'Use Router between networks.'],
    'router': ['A router or a wireless access point.', 'access point wap gateway wifi network nat dns rogue evil twin', 'Use Switch inside one network.'],
    'radio-tower': ['A cell tower or another transmitter that sends a radio signal, such as mobile or GPS.', 'cell cellular antenna transmitter broadcast signal gps mobile gsm lte 5g sms imsi stingray jamming', 'Use Router for an ordinary Wi-Fi network.'],
    'virus': ['Malware in general, or a virus that infects files.', 'malware ransomware infection infected keylogger spyware rootkit payload', 'Use Trojan if it hides in something wanted, and Worm if it spreads by itself.'],
    'token': ['An authentication, session or API token.', 'auth jwt api oauth access bearer mfa 2fa otp code credential ticket kerberos', 'Use Cookie if the browser stores it as one.'],
    'private-key': ['The secret half of a key pair.', 'secret asymmetric rsa ssh certificate signing pki', 'Use Public Key for the shared half and Generic Key for a symmetric key.'],
    'public-key': ['The shared half of a key pair.', 'asymmetric rsa certificate tls ssl pki', 'Use Private Key for the secret half.'],
    'generic-key': ['A symmetric key, or any key whose type does not matter.', 'symmetric aes key decryption encryption secret license', 'Use Password for something a person types.'],
    'password': ['A password, a PIN or a login credential.', 'login credential credentials pin passphrase secret username account wordlist guess', 'Use Token for a credential a system issues.'],
    'cpu': ['A processor, or a hardware-level target.', 'processor chip hardware spectre meltdown side channel firmware microcontroller embedded', ''],
    'shell': ['A command line, including a remote or reverse shell.', 'terminal console cmd bash powershell command line reverse shell remote code execution rce root', 'Use Software for an application with an interface.'],
    'webpage': ['A website or a web app. Type its name inside it.', 'website site browser web app url link portal login page social media phishing page meta twitter', 'Use Server when the machine behind it matters.'],
    'usb': ['A USB drive or another removable device.', 'flash drive thumb removable rubber ducky media device peripheral', ''],
    'pii': ['Data that should not be shared.', 'pii secret confidential sensitive leak stolen data personal identity information private name address ssn social security fingerprint biometric medical health record', 'Use Financial Information for card or bank details.'],
    'id-badge': ['An ID card or badge that shows who someone is or opens a door.', 'identity identification employee card access credential rfid nfc proximity pass lanyard keycard visitor cloned', 'Use Private Data for details about a person, and Password or Token for a login.'],
    'industrial-control-system': ['Equipment that controls a physical process.', 'ics scada plc power plant factory utility stuxnet centrifuge water grid ot', ''],
    'message': ['An email, a text message or another communication.', 'email mail sms text chat letter phishing spam communication request', 'Use Smartphone when the call or the device matters.'],
    'prompt': ['What someone types or sends to an AI model or a chatbot.', 'ai llm gpt chatbot chat assistant instructions question jailbreak prompt injection generative model', 'Use Message for a message to a person, AI Model for the model itself, and Bot for a chatbot or agent that uses one.'],
    'ai-model': ['A trained AI or machine learning model.', 'ai ml llm gpt machine learning neural network weights training trained classifier foundation generative artificial intelligence deep learning', 'Use Bot for a chatbot or agent that people talk to, and Prompt for what is sent to the model.'],
    'port': ['A network port, physical or logical.', 'ethernet jack open port scan nmap service socket network', ''],
    'smartphone': ['A phone or another mobile device.', 'phone mobile cell android iphone ios call vishing sim smishing app', ''],
    'camera': ['A security camera, a webcam or another device that records pictures or video.', 'video security cctv webcam surveillance recording footage photo iot', 'Use Monitored to say that an object is being watched.'],
    'software': ['An application or a program.', 'app application program update plugin library package install download supply chain', 'Use Shell for a command line and File for a single file.'],
    'financial-information': ['Card numbers, bank details or payment records.', 'credit card bank payment account number billing pci', 'Use Money for the funds themselves.'],
    'directory': ['Folders, or a file system tree.', 'folder path traversal file system tree active directory ldap listing', 'Use Database for structured records.'],
    'server': ['A machine that serves others.', 'host web server backend mail server dns data center machine', 'Leave it out if the database or webpage on it already tells the story.'],
    'building': ['A company, an organization or a physical site.', 'company business organization organisation corporation enterprise office headquarters vendor supplier manufacturer factory warehouse store shop bank hospital school facility premises site firm', 'Use Webpage for a company website, and Door for the way into a place.'],
    'door': ['A locked room, an office entrance or another physical barrier that someone must get through.', 'entrance entry building office room physical access badge tailgating piggybacking lobby gate', 'Use Building for the whole place, and Firewall for a barrier on a network.'],
    'dark-web': ['A hidden marketplace or forum.', 'tor onion marketplace sell sold leak forum underground', ''],
    'money': ['Funds that are stolen, paid or demanded.', 'cash funds ransom payment dollar bitcoin crypto transfer theft profit', 'Use Financial Information for the data about accounts.'],
    'dos': ['Traffic that overwhelms a target.', 'denial of service ddos flood flooding overwhelm crash syn', 'Use Ad Nauseam for repeated attempts that do not aim to overwhelm.'],
    'injection': ['Malicious input inserted into something.', 'inject sql xss command insert malicious input code syringe', ''],
    'stop': ['Something is halted or blocked.', 'halt block prevent denied end kill terminate', 'Use Remove for something deleted.'],
    'wait': ['Time passes before the next step, or something is held back until later.', 'delay hourglass timer time pause sleep dormant later schedule scheduled pending postpone timeout time bomb countdown', 'Use Stop for something that is halted or blocked.'],
    'user-error': ['A person makes the mistake that lets the attack work.', 'mistake human error confused tricked fooled misconfiguration click falls for social engineering', 'Use Vulnerable for a weakness in a system.'],
    'investigate': ['Looking for information.', 'osint recon reconnaissance search scan research look up enumerate discover find', 'Use Monitored for ongoing watching.'],
    'remove': ['Something is deleted.', 'delete erase wipe trash destroy clear logs', 'Use Corrupted if it still exists but is damaged.'],
    'monitored': ['Something is being watched.', 'watch spy eavesdrop sniff surveillance keylogger logging observed listen', 'Use Investigate for a one-time search.'],
    'cloaked': ['Something is hidden from view.', 'hidden invisible stealth conceal secret undetected unnoticed', 'Use Disguised if it is visible but pretends to be something else.'],
    'buggy': ['Software has a flaw in its code.', 'bug flaw defect error code glitch', 'Use Vulnerable when an attacker can exploit it.'],
    'shielded': ['An object is protected.', 'protected secure defended hardened patched safe antivirus', 'Use Encrypted if encryption is the protection.'],
    'corrupted': ['Data is damaged or altered.', 'tampered altered damaged modified changed integrity', 'Use Broken for a thing that no longer works.'],
    'ad-nauseam': ['Something is repeated over and over.', 'infinite repeat loop endless many attempts brute force unlimited again forever', 'Use DoS if the aim is to overwhelm the target.'],
    'broken': ['Something no longer works.', 'failed damaged down destroyed unusable not working', 'Use Offline if it is only disconnected.'],
    'encrypted': ['Data is unreadable without a key.', 'locked cipher tls https ransomware secure lock', 'Use Hashed for a one-way transformation.'],
    'unencrypted': ['Data can be read by anyone who gets it.', 'plaintext cleartext http unlocked open exposed', ''],
    'hashed': ['Data has gone through a one-way hash.', 'hash md5 sha bcrypt salt digest rainbow table', 'Use Encrypted if a key can reverse it.'],
    'online': ['An object is connected.', 'wifi wireless connected network internet public', ''],
    'offline': ['An object is disconnected.', 'disconnected down no network outage unavailable air gapped', 'Use Broken if it no longer works at all.'],
    'vulnerable': ['An object has a weakness an attacker can exploit.', 'weakness exploit cve cwe flaw exposed unpatched warning', 'Use User Error if the weakness is a person\'s mistake.'],
    'cia-triangle': ['The outcome: which of confidentiality, integrity and availability is breached.', 'confidentiality integrity availability impact breach outcome result', 'Use Malicious or Corrupted for a state, not an outcome.'],
    'malicious': ['An object is harmful or is under hostile control.', 'evil bad harmful compromised infected hostile skull dead', 'Use Virus, Trojan or Worm if you know the kind of malware.'],
    'disguised': ['Something pretends to be something it is not.', 'fake spoof spoofed impersonate pretend phishing masquerade pose false identity', 'Use Cloaked if it is hidden from view.'],
    'trojan': ['Harmful code hidden inside something the victim wants.', 'trojan horse malware hidden download backdoor', 'Use Worm if it spreads by itself.'],
    'worm': ['Malware that spreads by itself.', 'self replicating spread malware propagate wannacry notpetya', 'Use Virus if it needs a file or a person to spread.'],
  };
  for (const [id, [use, find, not]] of Object.entries(G)) Object.assign(VAPOR.ICONS[id], { use, find, not });

  // Where text sits inside the icons that can hold it: x, y and width as a share of the icon.
  VAPOR.TEXT_SPOT = {
    'user': [.5, .8, .5], 'custom-file': [.6, .52, .32], 'webpage': [.5, .63, .84], 'cloud': [.5, .6, .6],
    'computer': [.5, .43, .55], 'smartphone': [.5, .5, .46], 'cia-triangle': [.5, .73, .46], 'token': [.5, .37, .55], 'shielded': [.5, .45, .55],
  };

  VAPOR.ATTACK_TYPES = ['Social engineering', 'CAPEC-66: SQL Injection', 'CAPEC-63: Cross-Site Scripting (XSS)', 'CAPEC-62: Cross Site Request Forgery', 'CAPEC-88: OS Command Injection', 'CAPEC-242: Code Injection',
    'CAPEC-98: Phishing', 'CAPEC-163: Spear Phishing', 'CAPEC-407: Pretexting', 'CAPEC-94: Adversary in the Middle (AiTM)', 'CAPEC-49: Password Brute Forcing', 'CAPEC-565: Password Spraying', 'CAPEC-600: Credential Stuffing',
    'CAPEC-593: Session Hijacking', 'CAPEC-103: Clickjacking', 'CAPEC-125: Flooding', 'CAPEC-126: Path Traversal', 'CAPEC-100: Overflow Buffers', 'CAPEC-233: Privilege Escalation', 'CAPEC-185: Malicious Software Download', 'CAPEC-186: Malicious Software Update'];

  const STOP = new Set('a an and the of to in on for with that this is it or as by from into someone something how do i show my his her their be being can'.split(' '));
  const words = s => String(s).toLowerCase().split(/[^a-z0-9]+/).filter(w => w && !STOP.has(w));
  const stem = w => w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w;
  const hit = (q, w) => w === q ? 1 : (stem(w) === stem(q) ? .9 : (q.length > 2 && w.startsWith(q) ? .7 : 0));

  // Rank the VAPOR icons for a plain-language description.
  VAPOR.findIcons = query => {
    const qs = words(query);
    if (!qs.length) return [];
    return Object.entries(VAPOR.ICONS).map(([id, ic]) => {
      let score = 0;
      for (const q of qs) {
        const inName = Math.max(0, ...words(ic.name).map(w => hit(q, w)));
        const inFind = Math.max(0, ...words(ic.find).map(w => hit(q, w)));
        const inUse = Math.max(0, ...words(ic.use).map(w => hit(q, w)));
        score += Math.max(inName * 3, inFind * 2, inUse * 1);
      }
      return { id, score: score / Math.sqrt(qs.length) };
    }).filter(r => r.score >= .7).sort((a, b) => b.score - a.score);
  };
  // Search the extra icon libraries. The search words of each icon are split once and kept.
  const index = new Map();
  VAPOR.findExtra = query => {
    const qs = words(query), all = [];
    if (!qs.length) return all;
    for (const lib of VAPOR.EXTRA || []) {
      if (!index.has(lib)) index.set(lib, lib.icons.map(e => ({ name: words(e[0]), tags: [...new Set(words(e[1]))] })));
      index.get(lib).forEach((w, i) => {
        let score = 0, met = 0;
        for (const q of qs) { const s = Math.max(3 * Math.max(0, ...w.name.map(x => hit(q, x))), 1.5 * Math.max(0, ...w.tags.map(x => hit(q, x)))); score += s; if (s) met++; }
        if (score) all.push({ key: `extra:${lib.key}:${i}`, score: score * met / qs.length - w.name.length * .15 });
      });
    }
    const top = Math.max(0, ...all.map(r => r.score));
    return all.filter(r => r.score > .6 && r.score >= top * .4).sort((a, b) => b.score - a.score);
  };
  // The VAPOR icon that already means the same as an extra icon, if there is one.
  VAPOR.sameAs = name => { const m = VAPOR.findIcons(name)[0]; return m && m.score >= (words(name).length > 1 ? 2.6 : 1.8) ? VAPOR.ICONS[m.id] : null; };
}
