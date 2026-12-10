/*
 * Dinesh G: cold email ("Your team is hiring. Here’s what I can bring.")
 * --------------------------------------------------------------------------
 * Classic script (no modules) so it works from file:// via <script src="template.js">,
 * and from node via require('./template.js').
 *
 *   renderEmail(opts)      -> full HTML email (600px, table layout, inline styles)
 *   renderPlainText(opts)  -> plain-text version (no images, same copy)
 *   subjectLines(opts)     -> 3 subject suggestions for the chosen tone
 *   sceneFile(opts)        -> 'scene.gif' or 'scene-{slug}.gif'
 *   deckUrl(opts)          -> the deck link the email uses
 *   imageFiles(opts)       -> every hosted image the email points at
 *   slugify(text)          -> the slug used for personalised scenes and deck pages
 *
 * opts = {
 *   name, company, role,                 // recipient details (all optional)
 *   jobUrl,                              // the job posting (http/https); the hook links the role to it
 *   tone: 'friendly' | 'formal' | 'bold',
 *   customLine,                          // one personal line (optional)
 *   projects: ['buddyflare', 'voice'],   // ordered subset of the 2 projects (1-2)
 *   deck: 'link' | 'attached' | 'off',   // how the one-minute deck is offered (default 'link')
 *   deckUrl,                             // the pitch's deck link from the studio; default imageBase + 'hello' (generic deck)
 *   showPhoto: bool,                     // small photo in the signature (default true)
 *   showPS: bool,                        // the small ΤΕΛΟΣ footer (default true)
 *   imageBase: 'https://…/pitch/',       // where scene*.gif, work-*.jpg and dinesh.jpg are hosted
 *   personalScene: bool,                 // use scene-{slug}.gif instead of scene.gif
 *   sceneUrl,                            // full http(s) URL of the header animation (overrides the two above)
 *   canvas: 'paper' | 'white',           // background around the 600px letter
 *   subject                              // optional, used for <title>
 * }
 *
 * Every fact here comes from https://dineshg.xyz. Edit PROFILE / PROJECTS to update.
 */
(function (root) {
  'use strict';

  /* ------------------------------------------------------------------ data */

  var DEFAULT_IMAGE_BASE = 'https://dineshg.xyz/pitch/';

  var PROFILE = {
    name: 'Dinesh G',
    first: 'Dinesh',
    title: 'Full Stack Developer',
    place: 'Bangalore, India',
    email: 'me@dineshg.xyz',
    photo: 'dinesh.jpg', // 256 x 256, hosted with the other images, shown at 64 x 64
    links: {
      portfolio: 'https://dineshg.xyz',
      linkedin: 'https://www.linkedin.com/in/dinesh-g-28b71b199/',
      github: 'https://github.com/Dinesh-3018',
      resume: 'https://tinyurl.com/dinesh3018'
    },
    experienceNote: '3 years, all in production',
    experience: [
      {
        role: 'Software Engineer, Southern Guild', dates: '2025 – present',
        line: 'Cut natural-language search from 250 ms to 20 ms, led a RAG chat app from idea to MVP in under eight weeks (500+ users), and made a NestJS and PostgreSQL backend with 6M+ records 40% faster.'
      },
      {
        role: 'Software Developer Intern, Saptang Labs', dates: '2024 – 2025',
        line: 'Built Telegram monitoring across 4,500 groups, cut micro-frontend build time by 25%, and set up a private npm registry with MFA that reduced development time by 45%.'
      }
    ]
  };

  var PROJECTS = {
    buddyflare: {
      key: 'buddyflare', origin: 'own', name: 'Buddyflare', kind: 'Personal · open source',
      line: 'Open-source logging and alerts that run inside your own Cloudflare account.',
      live: 'https://buddy-clouds-site.dineshg3018.workers.dev/', cta: 'Visit →', image: 'work-buddyflare.jpg'
    },
    voice: {
      key: 'voice', origin: 'own', name: 'Voice Agent', kind: 'Personal · in progress',
      line: 'Multilingual voice agents on Azure, built to cost less and scale further. Currently in progress.',
      live: 'https://dineshg.xyz/work/voice-agent', cta: 'Case study →', image: 'work-voice-agent.jpg'
    }
  };

  var ALL_PROJECTS = ['buddyflare', 'voice'];
  var DECK_MODES = ['link', 'attached', 'off'];
  var DEFAULT_PROJECTS = ALL_PROJECTS.slice();
  var TONES = ['friendly', 'formal', 'bold'];

  /* ---------------------------------------------------------------- tokens */

  var C = {
    paper: '#EFE8DA',
    marble: '#F6EFE2',
    ink: '#1E1813',
    muted: '#75685A',
    accent: '#2F5D50',      // malachite: headline italic, rules, tab, frame mats, links, buttons
    accentDark: '#234539',  // button hover
    gold: '#C9A04A',        // ornaments and thin details only
    white: '#FFFFFF'
  };
  var HEAD = "Fraunces, Georgia, 'Times New Roman', serif";
  var SANS = "Inter, 'Helvetica Neue', Helvetica, Arial, sans-serif";
  var MONO = "ui-monospace, 'SF Mono', Menlo, Consolas, 'Courier New', monospace";

  /* --------------------------------------------------------------- helpers */

  function clean(v, max) {
    var s = (v === null || v === undefined) ? '' : String(v);
    s = s.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
    return max && s.length > max ? s.slice(0, max).trim() : s;
  }

  function esc(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function flag(v) { return v === undefined ? true : !!v; }

  function slugify(s) {
    return clean(s, 80).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  function imageBase(v) {
    var s = clean(v, 300).replace(/\s+/g, '');
    if (!s || /^(javascript|data|vbscript|file):/i.test(s)) return DEFAULT_IMAGE_BASE;
    return /\/$/.test(s) ? s : s + '/';
  }

  // Deck page: a safe custom URL, else the generic deck (imageBase + 'hello').
  // Company decks have random links, so only the pitch studio knows them and passes them in.
  function deckUrl(v, base) {
    var s = clean(v, 400).replace(/\s+/g, '');
    if (s && !/^(javascript|data|vbscript|file):/i.test(s)) return s;
    return base + 'hello';
  }

  // An http(s) link with nothing that could break out of an attribute, or ''.
  function webUrl(v) {
    var s = String(v || '').trim();
    return s.length <= 500 && /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : '';
  }

  function norm(o) {
    o = o || {};
    var picked = [];
    (Array.isArray(o.projects) ? o.projects : DEFAULT_PROJECTS).forEach(function (k) {
      if (PROJECTS.hasOwnProperty(k) && picked.indexOf(k) < 0) picked.push(k);
    });
    if (!picked.length) picked = DEFAULT_PROJECTS.slice();
    var base = imageBase(o.imageBase);
    var company = clean(o.company, 80);
    return {
      name: clean(o.name, 60),
      company: company,
      // "Full Stack Developer role" would read "…role role" in the copy
      role: clean(o.role, 80).replace(/\s+role$/i, ''),
      jobUrl: webUrl(o.jobUrl),
      tone: TONES.indexOf(o.tone) >= 0 ? o.tone : 'friendly',
      customLine: clean(o.customLine, 400),
      projects: picked,
      // 'link' by default; the older deckAttached:false still means no deck line.
      deck: DECK_MODES.indexOf(o.deck) >= 0 ? o.deck : (o.deckAttached === false ? 'off' : 'link'),
      deckUrl: deckUrl(o.deckUrl, base),
      showPhoto: flag(o.showPhoto),
      showPS: flag(o.showPS),
      imageBase: base,
      personalScene: !!o.personalScene,
      sceneUrl: webUrl(o.sceneUrl),
      // 'white' (or the older 'light') puts the letter on white; anything else is paper.
      canvas: (o.canvas === 'white' || o.canvas === 'light') ? 'white' : 'paper',
      subject: clean(o.subject, 160)
    };
  }

  // n = normalised options
  function sceneFile(n) {
    var slug = slugify(n.company);
    return n.personalScene && slug ? 'scene-' + slug + '.gif' : 'scene.gif';
  }

  /* ------------------------------------------------------------------ copy */

  // The hook names the role in `link`; with a job link, that phrase links to the posting.
  function hook(pre, link, post) { return { pre: pre, link: link, post: post }; }
  function hookText(h) { return h.pre + h.link + h.post; }

  // All copy is plain strings; HTML escaping happens at render time.
  function copy(n) {
    var R = n.role, Co = n.company, N = n.name;
    var fit = ', and it closely matches the work I do best.';
    var t = {
      eyebrow: 'Meanwhile, at ' + (Co || 'your') + ' HQ…',
      headline: ['Your team is hiring.', 'Here’s what I can bring.'],
      // "Ma’am" / "Sir" read better after Hello than after Hi
      greet: N ? (/^(ma.?am|madam|sir)$/i.test(N) ? 'Hello ' : 'Hi ') + N + ',' : 'Hello,',
      hook:
        R && Co ? hook('I came across the ', R + ' opening', ' at ' + Co + fit) :
        Co ? hook('I came across the ', 'open role', ' at ' + Co + fit) :
        R ? hook('I came across your ', R + ' opening', fit) :
        hook('I came across ', 'your opening', fit),
      intro: 'I’m Dinesh, a full stack developer based in Bangalore. I build web products end to end, from schema to screen: databases, APIs, authentication and the interfaces people use every day.',
      expTitle: 'Experience',
      expNote: PROFILE.experienceNote,
      projTitle: 'Projects',
      // Link mode: one sentence with a short link. Attached mode: the old line. Off: nothing.
      deck:
        n.deck === 'link' ? { pre: 'I’ve put together a one-minute introduction, which you can ', link: 'watch in your browser', post: '.' } :
        n.deck === 'attached' ? { pre: 'I’ve attached a one-minute deck with more detail.', link: '', post: '' } :
        null,
      deckPlain:
        n.deck === 'link' ? 'My one-minute introduction: ' + n.deckUrl :
        n.deck === 'attached' ? 'I’ve attached a one-minute deck with more detail.' :
        '',
      close: 'If my experience could help ' + 'your team' + ', I would welcome a short conversation.',
      cta: 'Let’s talk',
      orReply: 'or simply reply to this email.',
      orReplyPlain: 'You can simply reply to this email.',
      signoff: 'Best regards,',
      replySubject: 'Re: Your introduction' + (Co ? ' to ' + Co : ''),
      alt: 'Illustration of Dinesh arriving at ' + (Co ? 'the ' + Co + ' office' : 'your office') +
        (n.deck === 'link' ? ' (links to his one-minute introduction)' : ''),
      preheader: 'A brief introduction from Dinesh G, a full stack developer based in Bangalore.'
    };

    if (n.tone === 'formal') {
      t.eyebrow = '';
      t.headline = ['A brief introduction', 'from Dinesh G'];
      t.greet = N ? 'Dear ' + N + ',' : 'Dear Hiring Team,';
      var interest = 'I am writing to express my interest in ';
      t.hook =
        R && Co ? hook(interest + 'the ', R + ' role', ' at ' + Co + '.') :
        Co ? hook(interest + 'the ', 'open role', ' at ' + Co + '.') :
        R ? hook(interest + 'the ', R + ' role', ' on your team.') :
        n.jobUrl ? hook(interest, 'your open role', '.') :
        hook('I am writing to introduce myself in case your team is hiring.', '', '');
      t.intro = 'My name is Dinesh G, and I am a full stack developer based in Bangalore. I build web products end to end, from database design and APIs to authentication and the interfaces people use every day.';
      if (n.deck === 'link') t.deck.pre = 'I have prepared a one-minute introduction, which you can ', t.deck.link = 'view in your browser';
      if (n.deck === 'attached') t.deck.pre = t.deckPlain = 'I have attached a one-minute deck with further detail.';
      t.close = 'If my experience could be of use to ' + 'your team' + ', I would welcome the opportunity to discuss it.';
      t.cta = 'Get in touch';
      t.orReply = 'or reply to this email.';
      t.orReplyPlain = 'You are welcome to reply directly to this email.';
      t.signoff = 'Kind regards,';
      t.preheader = 'An introduction from Dinesh G, full stack developer, with a selection of recent work.';
    } else if (n.tone === 'bold') {
      var strong = ', and I believe my record makes a strong case for it.';
      t.headline = ['Your team is hiring.', 'I’m ready to deliver.'];
      t.hook =
        R && Co ? hook('I want the ', R + ' role', ' at ' + Co + strong) :
        Co ? hook('I want the ', 'open role', ' at ' + Co + strong) :
        R ? hook('I want the ', R + ' role', ' on your team' + strong) :
        n.jobUrl ? hook('I want ', 'your open role', strong) :
        hook('If your team is building something ambitious, I would like to be part of it.', '', '');
      t.close = 'I would welcome twenty minutes to show you what I can bring to ' + 'your team' + '.';
      t.signoff = 'I look forward to hearing from you,';
      t.preheader = 'A full stack developer who delivers end to end, with results to show for it.';
    }

    t.replyHref = 'mailto:' + PROFILE.email + '?subject=' + encodeURIComponent(t.replySubject);
    return t;
  }

  function subjectLines(o) {
    var n = norm(o);
    var R = n.role, Co = n.company;
    if (n.tone === 'formal') {
      return [
        (R || 'Full Stack Developer') + (Co ? ' at ' + Co : '') + ' · Dinesh G',
        'Application for the ' + (R || 'Full Stack Developer') + ' role',
        'Introduction: Dinesh G, full stack developer'
      ];
    }
    if (n.tone === 'bold') {
      return [
        'Your next full stack developer' + (Co ? ' at ' + Co : ''),
        (Co ? Co + ' is hiring' : 'You’re hiring') + ', and I’m ready to deliver',
        'I build from schema to screen' + (Co ? ', and I’d like to do it at ' + Co : '')
      ];
    }
    return [
      R ? 'Regarding the ' + R + ' role' + (Co ? ' at ' + Co : '') : 'Regarding the open role' + (Co ? ' at ' + Co : ' on your team'),
      'A full stack developer for ' + (Co || 'your team'),
      'A short introduction from Dinesh G'
    ];
  }

  /* ------------------------------------------------------------ HTML bits */

  function p(html, top, extra) {
    return '<div style="font-family:' + SANS + ';font-size:16px;line-height:26px;color:' + C.ink + ';padding-top:' + (top === undefined ? 16 : top) + 'px;' + (extra || '') + '">' + html + '</div>';
  }

  function a(href, text, style) {
    return '<a href="' + esc(href) + '" target="_blank" style="' + style + '">' + esc(text) + '</a>';
  }

  function cell(w, h, color) {
    return '<td' + (w ? ' width="' + w + '"' : '') + ' height="' + h + '" bgcolor="' + color + '" style="' + (w ? 'width:' + w + 'px;' : '') + 'height:' + h + 'px;background-color:' + color + ';font-size:0;line-height:0;"></td>';
  }

  // Wraps `innerTd` (a <td>…</td> with its own border) in a hard ink drop shadow of `s` px,
  // drawn with table cells so it works without box-shadow. `bg` = colour behind the shadow.
  function shadowed(innerTd, s, bg) {
    return '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;">' +
      '<tr>' + innerTd +
        '<td width="' + s + '" valign="top" bgcolor="' + C.ink + '" style="width:' + s + 'px;background-color:' + C.ink + ';">' +
          '<table role="presentation" width="' + s + '" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;"><tr>' + cell(s, s, bg) + '</tr></table>' +
        '</td>' +
      '</tr>' +
      '<tr><td colspan="2" style="font-size:0;line-height:0;">' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;"><tr>' + cell(s, s, bg) + cell(0, s, C.ink) + '</tr></table>' +
      '</td></tr>' +
    '</table>';
  }

  // Section heading with an optional muted note on the same line ("Experience · 3 years, all in production").
  function heading(title, note) {
    return '<div style="padding-top:30px;font-family:' + HEAD + ';font-size:22px;line-height:28px;font-weight:800;color:' + C.ink + ';">' + esc(title) +
      (note ? '<span style="font-weight:400;font-style:italic;font-size:17px;color:' + C.muted + ';"> &nbsp;·&nbsp; ' + esc(note) + '</span>' : '') +
    '</div>';
  }

  // Plain experience entries: bold role line, muted dates on the right, one sentence under it.
  function experienceList(list) {
    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:12px;border-collapse:collapse;">' +
      list.map(function (e, i) {
        var top = i ? 18 : 0;
        // The dates follow the title and drop under it on a narrow screen (no media query needed,
        // so it holds after Gmail or Outlook strip the <style> block from a pasted email).
        return '<tr>' +
          '<td valign="top" style="padding:' + top + 'px 0 0 0;font-family:' + HEAD + ';font-size:18px;line-height:24px;font-weight:700;color:' + C.ink + ';">' + esc(e.role) +
            '<span style="font-family:' + SANS + ';font-size:13px;line-height:24px;font-weight:400;color:' + C.muted + ';white-space:nowrap;">&nbsp;&nbsp;·&nbsp;&nbsp;' + esc(e.dates) + '</span>' +
          '</td>' +
        '</tr>' +
        '<tr><td style="padding:4px 0 0 0;font-family:' + SANS + ';font-size:15px;line-height:24px;color:' + C.ink + ';">' + esc(e.line) + '</td></tr>';
      }).join('') +
    '</table>';
  }

  function thumb(pr, base, w) {
    var h = Math.round(w * 375 / 600);
    return '<a href="' + esc(pr.live) + '" target="_blank" style="text-decoration:none;display:block;">' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + C.accent + '" style="border-collapse:separate;width:100%;background-color:' + C.accent + ';border:5px solid ' + C.ink + ';">' +
        '<tr><td bgcolor="' + C.paper + '" style="padding:0;border:4px solid ' + C.accent + ';background-color:' + C.paper + ';">' +
          '<img class="g-thumb" src="' + esc(base + pr.image) + '" width="' + w + '" height="' + h + '" alt="' + esc(pr.name) + '" style="display:block;width:100%;max-width:' + w + 'px;height:auto;border:0;font-family:' + HEAD + ';font-size:16px;line-height:20px;font-weight:700;color:' + C.ink + ';text-align:center;">' +
        '</td></tr>' +
      '</table>' +
    '</a>';
  }

  // One project: an inline-block up to COL px wide. Two fit side by side in the 510px column;
  // on a phone each takes the full width and they stack.
  var COL = 254;
  function workCell(pr, base) {
    return '<div class="g-col" style="display:inline-block;vertical-align:top;width:100%;max-width:' + COL + 'px;">' +
      '<div class="g-colin" style="padding:0 5px 26px 5px;text-align:left;font-size:14px;">' +
      thumb(pr, base, COL - 28) +
      '<div style="padding-top:12px;font-family:' + HEAD + ';font-size:19px;line-height:24px;font-weight:700;">' +
        a(pr.live, pr.name, 'color:' + C.ink + ';text-decoration:none;') +
      '</div>' +
      '<div style="font-family:' + SANS + ';font-size:14px;line-height:21px;color:' + C.muted + ';padding-top:3px;">' + esc(pr.line) + '</div>' +
      '<div style="font-family:' + SANS + ';font-size:13px;line-height:20px;font-weight:600;padding-top:7px;">' +
        a(pr.live, pr.cta, 'color:' + C.accent + ';text-decoration:none;') +
      '</div>' +
    '</div></div>';
  }

  function worksGrid(keys, base) {
    // Outlook for Windows ignores inline-block, so it gets a two-column table in conditional comments.
    var cells = keys.map(function (k) { return workCell(PROJECTS[k], base); });
    var mso = cells.map(function (c, i) {
      return (i ? '<!--[if mso]></td><td width="' + COL + '" valign="top"><![endif]-->' : '') + c;
    }).join('');
    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:18px;border-collapse:collapse;"><tr>' +
      '<td align="center" style="padding:0;text-align:center;font-size:0;line-height:0;">' +
        '<!--[if mso]><table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td width="' + COL + '" valign="top"><![endif]-->' +
        mso +
        '<!--[if mso]></td></tr></table><![endif]-->' +
      '</td>' +
    '</tr></table>';
  }

  function button(href, text) {
    return '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;"><tr>' +
      '<td class="g-btn" align="center" bgcolor="' + C.accent + '" style="background-color:' + C.accent + ';border:2px solid ' + C.ink + ';border-radius:999px;box-shadow:3px 4px 0 ' + C.ink + ';mso-padding-alt:12px 26px;">' +
        '<a href="' + esc(href) + '" target="_blank" style="display:inline-block;padding:12px 26px;font-family:' + SANS + ';font-size:16px;line-height:20px;font-weight:600;color:' + C.marble + ';text-decoration:none;border-radius:999px;white-space:nowrap;">' + esc(text) + '&nbsp;&nbsp;→</a>' +
      '</td>' +
    '</tr></table>';
  }

  /* ------------------------------------------------------------ render HTML */

  function renderEmail(o) {
    var n = norm(o);
    var t = copy(n);
    var L = PROFILE.links;
    var base = n.imageBase;
    var subject = n.subject || subjectLines(n)[0];
    var outer = n.canvas === 'white' ? C.white : C.paper;
    var linkStyle = 'color:' + C.accent + ';text-decoration:underline;text-underline-offset:3px;';

    var head = '' +
      '<!DOCTYPE html>\n' +
      '<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">\n' +
      '<head>\n' +
      '<meta charset="utf-8">\n' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
      '<meta http-equiv="X-UA-Compatible" content="IE=edge">\n' +
      '<meta name="x-apple-disable-message-reformatting">\n' +
      '<meta name="format-detection" content="telephone=no, address=no, email=no, date=no, url=no">\n' +
      '<meta name="color-scheme" content="light only">\n' +
      '<meta name="supported-color-schemes" content="light">\n' +
      '<title>' + esc(subject) + '</title>\n' +
      '<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->\n' +
      '<style>\n' +
      ':root{color-scheme:light only;supported-color-schemes:light;}\n' +
      'body{margin:0;padding:0;width:100% !important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}\n' +
      'table,td{border-collapse:collapse;mso-table-lspace:0pt;mso-table-rspace:0pt;}\n' +
      'img{border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic;}\n' +
      'a[x-apple-data-detectors]{color:inherit !important;text-decoration:none !important;}\n' +
      '.g-btn:hover{background-color:' + C.accentDark + ' !important;}\n' +
      '@media screen and (max-width:620px){\n' +
      '  .g-pad{padding-left:22px !important;padding-right:22px !important;}\n' +
      '  .g-hero{padding:10px 9px 0 9px !important;}\n' +
      '  .g-h1{font-size:31px !important;line-height:36px !important;}\n' +
      '  .g-col{display:block !important;width:100% !important;max-width:100% !important;}\n' +
      '  .g-colin{padding:0 0 28px 0 !important;}\n' +
      '  .g-thumb{max-width:100% !important;}\n' +
      '}\n' +
      '</style>\n' +
      '</head>\n';

    var preheader = '' +
      '<div style="display:none;font-size:1px;color:' + outer + ';line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">' +
        esc(t.preheader) + '&nbsp;&#847;&nbsp;&#847;&nbsp;&#847;&nbsp;&#847;&nbsp;&#847;&nbsp;&#847;&nbsp;&#847;&nbsp;&#847;&nbsp;&#847;&nbsp;&#847;&nbsp;&#847;&nbsp;&#847;' +
      '</div>';

    // Hero: comic caption tab + the animated scene in an ink frame with a hard shadow.
    var caption = t.eyebrow
      ? '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;"><tr>' +
          '<td bgcolor="' + C.accent + '" style="background-color:' + C.accent + ';border:2px solid ' + C.ink + ';border-bottom:0;padding:6px 14px 5px 14px;font-family:' + HEAD + ';font-size:15px;line-height:20px;font-style:italic;font-weight:600;color:' + C.marble + ';">' + esc(t.eyebrow) + '</td>' +
        '</tr></table>'
      : '';
    var sceneImg = '<img src="' + esc(n.sceneUrl || (base + sceneFile(n))) + '" width="560" height="280" alt="' + esc(t.alt) + '" style="display:block;width:100%;max-width:560px;height:auto;border:0;background-color:' + C.paper + ';font-family:' + HEAD + ';font-size:16px;line-height:22px;font-style:italic;color:' + C.muted + ';text-align:center;">';
    // Link mode: the header animation opens the hosted deck.
    if (n.deck === 'link') sceneImg = '<a href="' + esc(n.deckUrl) + '" target="_blank" style="display:block;text-decoration:none;border:0;">' + sceneImg + '</a>';
    var scene = '<td bgcolor="' + C.paper + '" style="background-color:' + C.paper + ';border:2px solid ' + C.ink + ';padding:0;">' + sceneImg + '</td>';
    var hero = '<tr><td class="g-hero" style="padding:12px 11px 0 11px;">' + caption + shadowed(scene, 4, C.marble) + '</td></tr>';

    // text-wrap:balance avoids a one-word last line where supported. (Not a no-break space: that overflows
    // 375px screens once Gmail strips the <style> block.)
    var headline = '<div class="g-h1" style="font-family:' + HEAD + ';font-size:38px;line-height:43px;font-weight:800;letter-spacing:-0.3px;color:' + C.ink + ';text-wrap:balance;">' +
        esc(t.headline[0]) + '<br><span style="color:' + C.accent + ';font-style:italic;">' + esc(t.headline[1]) + '</span>' +
      '</div>' +
      '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0 22px 0;border-collapse:collapse;"><tr>' + cell(56, 3, C.accent) + '</tr></table>';

    var experience = heading(t.expTitle, t.expNote) + experienceList(PROFILE.experience);
    var projects = heading(t.projTitle) + worksGrid(n.projects, base);
    var deckLine = !t.deck ? '' : p(esc(t.deck.pre) + (t.deck.link ? a(n.deckUrl, t.deck.link, linkStyle) : '') + esc(t.deck.post), 0);

    var body = '' +
      headline +
      p(esc(t.greet), 0) +
      p(esc(t.hook.pre) + (t.hook.link && n.jobUrl ? a(n.jobUrl, t.hook.link, linkStyle) : esc(t.hook.link)) + esc(t.hook.post)) +
      p(esc(t.intro)) +
      (n.customLine ? p(esc(n.customLine)) : '') +
      experience +
      projects +
      deckLine +
      p(esc(t.close), t.deck ? 16 : 0) +
      '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:18px;"><tr>' +
        '<td valign="middle" style="padding:0 16px 6px 0;">' + button(t.replyHref, t.cta) + '</td>' +
        '<td valign="middle" style="padding:0 0 6px 0;font-family:' + SANS + ';font-size:14px;line-height:20px;color:' + C.muted + ';">' + esc(t.orReply) + '</td>' +
      '</tr></table>';

    var dot = ' &nbsp;·&nbsp; ';
    var sigText = '' +
      '<div style="font-family:' + HEAD + ';font-size:22px;line-height:26px;font-weight:800;color:' + C.ink + ';">' + esc(PROFILE.name) + '</div>' +
      '<div style="font-family:' + SANS + ';font-size:13px;line-height:20px;color:' + C.muted + ';padding-top:3px;">' + esc(PROFILE.title) + ' · ' + esc(PROFILE.place) + '</div>' +
      '<div style="font-family:' + SANS + ';font-size:13px;line-height:20px;color:' + C.muted + ';padding-top:6px;">' +
        a(L.portfolio, 'Portfolio', linkStyle) + dot +
        a(L.linkedin, 'LinkedIn', linkStyle) + dot +
        a(L.github, 'GitHub', linkStyle) + dot +
        a(L.resume, 'Résumé', linkStyle) +
      '</div>';

    var sig = '' +
      p(esc(t.signoff), 30) +
      '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:12px;"><tr>' +
        (n.showPhoto
          ? '<td width="82" valign="top" style="width:82px;padding-right:16px;">' +
              '<img src="' + esc(base + PROFILE.photo) + '" width="64" height="64" alt="Dinesh G" style="display:block;width:64px;height:64px;border:2px solid ' + C.ink + ';border-radius:12px;background-color:' + C.paper + ';font-family:' + SANS + ';font-size:11px;line-height:14px;color:' + C.muted + ';">' +
            '</td>'
          : '') +
        '<td valign="middle">' + sigText + '</td>' +
      '</tr></table>' +
      (n.showPS
        ? '<div style="font-family:' + HEAD + ';font-size:12px;line-height:18px;letter-spacing:3px;color:' + C.muted + ';text-align:center;padding-top:30px;">' + '<span style="color:' + C.gold + ';">·</span>&nbsp;ΤΕΛΟΣ&nbsp;<span style="color:' + C.gold + ';">·</span></div>'
        : '');

    // The letter: marble card, ink outline, hard ink shadow (6px), all table cells.
    var card = '<td bgcolor="' + C.marble + '" style="background-color:' + C.marble + ';border:2px solid ' + C.ink + ';">' +
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' +
          hero +
          '<tr><td class="g-pad" style="padding:34px 40px 36px 40px;">' + body + sig + '</td></tr>' +
        '</table>' +
      '</td>';

    var doc = '' +
      '<body style="margin:0;padding:0;background-color:' + outer + ';" bgcolor="' + outer + '">\n' +
      preheader + '\n' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + outer + '" style="width:100%;background-color:' + outer + ';">\n' +
      '<tr><td align="center" style="padding:28px 10px 36px 10px;">\n' +
      '<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td><![endif]-->\n' +
      '<table role="presentation" class="g-container" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;border-collapse:collapse;"><tr><td>\n' +
      shadowed(card, 6, outer) + '\n' +
      '</td></tr></table>\n' +
      '<!--[if mso]></td></tr></table><![endif]-->\n' +
      '</td></tr>\n' +
      '</table>\n' +
      '</body>\n</html>\n';

    return head + doc;
  }

  /* ------------------------------------------------------------ plain text */

  function wrap(text, width, indent) {
    width = width || 72;
    indent = indent || '';
    var words = String(text).split(' ');
    var lines = [], line = '';
    words.forEach(function (w) {
      if ((line + ' ' + w).trim().length > width - indent.length) { if (line) lines.push(indent + line); line = w; }
      else line = (line ? line + ' ' : '') + w;
    });
    if (line) lines.push(indent + line);
    return lines.join('\n');
  }

  function renderPlainText(o) {
    var n = norm(o);
    var t = copy(n);
    var L = PROFILE.links;
    var out = [];

    out.push(t.headline[0] + ' ' + t.headline[1], '');
    out.push(t.greet, '', wrap(hookText(t.hook)));
    // Its own line, never wrapped, so it stays clickable.
    if (n.jobUrl) out.push('Job posting: ' + n.jobUrl);
    out.push('', wrap(t.intro));
    if (n.customLine) out.push('', wrap(n.customLine));
    out.push('', t.expTitle.toUpperCase() + ' · ' + t.expNote, '');
    PROFILE.experience.forEach(function (e) {
      out.push(e.role + ' · ' + e.dates, wrap(e.line), '');
    });
    out.push(t.projTitle.toUpperCase(), '');
    n.projects.forEach(function (k) {
      var pr = PROJECTS[k];
      out.push('- ' + wrap(pr.name + ': ' + pr.line, 72, '  ').slice(2), '  ' + pr.live, '');
    });
    // The deck URL stays on the same line as its label (never wrapped), so it stays clickable.
    if (t.deckPlain) out.push(n.deck === 'link' ? t.deckPlain : wrap(t.deckPlain), '');
    out.push(wrap(t.close + ' ' + t.orReplyPlain));
    out.push('', t.signoff, PROFILE.name, PROFILE.title + ' · ' + PROFILE.place, '',
      'Portfolio  ' + L.portfolio,
      'LinkedIn   ' + L.linkedin,
      'GitHub     ' + L.github,
      'Résumé     ' + L.resume
    );
    return out.join('\n') + '\n';
  }

  /* --------------------------------------------------------------- export */

  var api = {
    renderEmail: renderEmail,
    renderPlainText: renderPlainText,
    subjectLines: subjectLines,
    sceneFile: function (o) { return sceneFile(norm(o)); },
    deckUrl: function (o) { return norm(o).deckUrl; },
    imageFiles: function (o) {
      var n = norm(o);
      return [sceneFile(n)]
        .concat(n.projects.map(function (k) { return PROJECTS[k].image; }))
        .concat(n.showPhoto ? [PROFILE.photo] : []);
    },
    slugify: slugify,
    normalize: norm,
    PROFILE: PROFILE,
    PROJECTS: PROJECTS,
    ALL_PROJECTS: ALL_PROJECTS,
    DEFAULT_PROJECTS: DEFAULT_PROJECTS,
    DEFAULT_IMAGE_BASE: DEFAULT_IMAGE_BASE
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.DineshEmail = api;
    root.renderEmail = renderEmail;
    root.renderPlainText = renderPlainText;
    root.subjectLines = subjectLines;
  }
})(typeof window !== 'undefined' ? window : this);
