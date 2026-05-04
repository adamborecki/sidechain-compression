// ========================================
// Sidechain — Lesson Content
//
// Each lesson has multiple steps. A step can include:
//   - text: HTML content explaining the concept
//   - listenFor: callout describing what to listen for
//   - usecase: optional usecase preset to auto-load (sets sources + knobs)
//   - controls: optional list of param sliders to expose inline
//   - presets: optional list of preset try-buttons
//   - question: optional comprehension MC question
// ========================================

export const LESSONS = [
  /* ---------- L1: What is a compressor? ---------- */
  {
    id: 'compression',
    title: 'What a compressor does',
    steps: [
      {
        text: `
          <p>Before sidechain, you need to know what a <strong>compressor</strong> is.</p>
          <p>A compressor is an automatic volume knob. When the input signal is louder than a chosen
             <strong>threshold</strong>, the compressor turns the volume down. When it drops back below
             the threshold, the compressor lets it rise again.</p>
          <p>The five basic controls:</p>
          <ul>
            <li><strong>Threshold</strong> (dB) — the loudness level at which compression starts.</li>
            <li><strong>Ratio</strong> (N:1) — how aggressively levels above threshold are reduced.
                4:1 means: for every 4 dB above threshold, only 1 dB comes out.</li>
            <li><strong>Attack</strong> (ms) — how quickly the compressor responds once threshold is crossed.</li>
            <li><strong>Release</strong> (ms) — how quickly it lets go after the signal drops.</li>
            <li><strong>Makeup</strong> (dB) — extra gain added back to compensate for what was reduced.</li>
          </ul>
          <p>A normal compressor watches the same signal it's compressing. <strong>Sidechain compression</strong>
             is the twist: it watches a <em>different</em> signal — called the <strong>key</strong> or <strong>trigger</strong> —
             and uses that to decide when to duck the target.</p>
        `,
      },
      {
        text: `
          <p>The simplest mental model:</p>
          <p style="margin: 0.5rem 0; padding: 0.6rem 0.8rem; background: var(--bg-inset); border-radius: 8px; font-family: ui-monospace, monospace; font-size: 0.85rem;">
          KEY signal &nbsp;→ &nbsp;[detector] &nbsp;→ &nbsp;controls volume of &nbsp;→ &nbsp;TARGET signal &nbsp;→ &nbsp;OUT</p>
          <p>Whenever the key is loud, the target gets quieter. When the key is quiet, the target plays at full volume.</p>
          <p>That single trick powers four very different effects, depending on what you pick for the key and the target — which is what the rest of these lessons cover.</p>
        `,
        question: {
          q: 'What makes sidechain compression different from a normal compressor?',
          options: [
            'It uses a faster attack time.',
            'It is triggered by a different signal than the one being compressed.',
            'It uses a brick-wall ratio.',
            'It only works on bass instruments.',
          ],
          correct: 1,
          explain: 'The key (trigger) signal is separate from the target. A regular compressor reacts to the same signal it processes; sidechain reacts to whatever you route into the key input.',
        },
      },
    ],
  },

  /* ---------- L2: Pumping (EDM) ---------- */
  {
    id: 'pumping',
    title: 'Use case 1: EDM Pumping',
    steps: [
      {
        usecase: 'pumping',
        text: `
          <p>The classic dance music sound. The <strong>kick drum</strong> is the key, and the <strong>bass</strong>
             (or a synth pad) is the target. Every time the kick hits, the bass momentarily drops in volume,
             then rises back up — that "breathing" feel is the pump.</p>
          <p>Why? Two reasons:</p>
          <ul>
            <li><strong>Spectral room</strong> — kick and bass share the same frequency range. Ducking the bass
                briefly lets the kick punch through cleanly without muddying.</li>
            <li><strong>Rhythmic groove</strong> — the audible swell adds movement and energy.</li>
          </ul>
        `,
        listenFor: 'Ensure the "key" (sidechain in) is set to the Kick, and the target (compressed) is set to Bass (Sustained). Click play, then toggle Bypass on/off. Without sidechain, the bass and kick fight. With it, the kick is crisp and the bass "breathes" between kicks.',
      },
      {
        usecase: 'pumping',
        text: `
          <p>Try the controls. For pumping, you typically want:</p>
          <ul>
            <li><strong>Fast attack</strong> (1–10 ms) — clamp down quickly when the kick hits.</li>
            <li><strong>Medium release</strong> (80–200 ms) — let the bass come back smoothly between kicks.</li>
            <li><strong>Heavy ratio</strong> (4:1 to 10:1) — really commit to the duck.</li>
            <li><strong>Threshold</strong> set so the meter shows ~6–12 dB of gain reduction on each kick.</li>
          </ul>
          <p>Watch the gain reduction meter and the pump curve. The pump curve should swing down on every kick, then recover before the next one.</p>
        `,
        controls: ['threshold', 'ratio', 'attack', 'release'],
      },
      {
        text: `
          <p>If the release is too <strong>short</strong>, the bass jumps back too fast and you get a clicky, unnatural pulse.</p>
          <p>If the release is too <strong>long</strong>, the bass never fully recovers between kicks — it just sounds quieter overall, with no rhythmic motion.</p>
          <p>The sweet spot is when the bass volume curves gently back to near-unity right before the next kick lands. Look at the pump curve and try to make it look like a series of smooth dips.</p>
        `,
        question: {
          q: 'For EDM pumping, the most common attack setting is:',
          options: [
            'Very slow (50–200 ms) so the kick is preserved',
            'Very fast (1–10 ms) so the duck is committed before the kick decays',
            'Doesn\'t matter — only release affects the pump',
            'Always 0 ms (instantaneous)',
          ],
          correct: 1,
          explain: 'A fast attack clamps down quickly so the bass is already ducked while the kick is still ringing. A slow attack would let the bass and kick collide before compression kicks in.',
        },
      },
    ],
  },

  /* ---------- L3: Ducking (broadcast) ---------- */
  {
    id: 'ducking',
    title: 'Use case 2: Broadcast Ducking',
    steps: [
      {
        usecase: 'ducking',
        text: `
          <p>Same mechanism, very different goal. In radio, podcasts, and video voiceovers, music underneath the
             host needs to step out of the way whenever the host speaks — and step back up the moment they stop.</p>
          <p>Here the <strong>voice</strong> is the key and the <strong>music bed</strong> is the target.</p>
          <p>The pump is invisible — listeners shouldn't notice the music ducking, only that they can clearly hear the host.</p>
          <p class="note"><strong>Note:</strong> the synthesized voice here is a rough emulation — it sounds robotic and a little crazy. Use your imagination and pretend it's a real announcer; the ducking <em>behavior</em> is what matters.</p>
        `,
        listenFor: 'Toggle Bypass. Without sidechain, the voice fights the music. With it, the music "breathes" around the voice automatically.',
      },
      {
        usecase: 'ducking',
        text: `
          <p>For ducking, the settings are very different from EDM pumping:</p>
          <ul>
            <li><strong>Slow attack</strong> (20–100 ms) — gradual fade-down sounds natural, not jarring.</li>
            <li><strong>Slow release</strong> (300–1000 ms) — music returns smoothly between sentences, not abruptly.</li>
            <li><strong>Modest ratio</strong> (2:1 to 4:1) and lots of headroom — you usually only need 6–10 dB of GR.</li>
          </ul>
          <p>The whole point is that listeners <em>don't notice</em> the compressor working. If you hear it pump, you've gone too far.</p>
        `,
        controls: ['threshold', 'ratio', 'attack', 'release'],
      },
      {
        text: `
          <p>An important detail: in broadcast, ducking is often used in series with normal vocal compression. The
             vocal is compressed against itself first (to even out level), then routed as the key for ducking the music.</p>
          <p>Another trick — many broadcast tools add a small amount of <strong>look-ahead</strong> so the duck starts
             a few milliseconds before the voice arrives. We're not implementing that here, but it's why pro broadcast
             ducking sounds even more transparent than what you'll get in a basic plugin.</p>
        `,
        question: {
          q: 'Why does broadcast ducking use a slow attack (20–100 ms) instead of a fast one?',
          options: [
            'A fast attack would reduce gain reduction too much',
            'A slow attack lets the music fade down gradually so listeners don\'t notice the duck',
            'Slow attack preserves the kick transient',
            'Attack time has no effect on how noticeable the ducking sounds',
          ],
          correct: 1,
          explain: 'The whole goal of broadcast ducking is transparency. A fast attack causes an abrupt, jarring drop in the music the moment the host speaks. A slow attack eases the music down gradually — listeners hear the voice clearly without noticing the music moving.',
        },
      },
    ],
  },

  /* ---------- L4: De-essing ---------- */
  {
    id: 'deess',
    title: 'Use case 3: De-Essing',
    steps: [
      {
        usecase: 'deess',
        text: `
          <p>De-essing is sidechain compression's smartest trick. The harsh "sss" and "shh" sounds in vocals live
             in a narrow frequency band — usually 5–8 kHz. They're loud, brief, and irritating, but the rest of the
             vocal is fine.</p>
          <p>You could just turn down the whole vocal, but then you'd lose the body. Instead, de-essing routes the
             <strong>same vocal</strong> as both key AND target — and applies a <strong>high-pass filter on the key only</strong>.</p>
          <p>The compressor now only "sees" the high frequencies. When sibilance spikes, it ducks the whole vocal — but
             only briefly, only on those moments.</p>
          <p class="note"><strong>Note:</strong> the synthesized voice here sounds artificial and has heavy added high-frequency content because the "voice" is a mix of pitched tones <em>plus</em> noise — and that noise component represents <em>sibilance</em>. What you might think sounds like a hi-hat is actually meant to be the consonants ("sss", "shh"). A real voice is musical notes (vowels) plus noise (consonants); imagine a real vocalist and the de-essing concept is the same.</p>
        `,
        listenFor: 'Bypass off, you should hear sharp "sss" peaks. With it on, the peaks are tamed but the body of the vocal is untouched.',
      },
      {
        usecase: 'deess',
        text: `
          <p>The key control here is the <strong>SC HPF</strong>. Sweep it up:</p>
          <ul>
            <li>At <strong>20 Hz</strong> the key sees everything, just like normal compression.</li>
            <li>Around <strong>4–6 kHz</strong>, the key starts ignoring vowels and only reacts to sibilants.</li>
            <li>By <strong>8 kHz</strong>, only the brightest "sss" peaks remain in the key signal.</li>
          </ul>
          <p>You also typically want very fast attack (~0.1–1 ms) and short release (~30–80 ms) so only the sibilant
             gets caught, not the surrounding speech.</p>
        `,
        controls: ['hpf', 'attack', 'release', 'threshold'],
      },
      {
        text: `
          <p>De-essing is often called <strong>frequency-dependent compression</strong> or <strong>dynamic EQ</strong> — and that's
             exactly what's happening. You're using sidechain to make the compressor frequency-selective.</p>
          <p>The same trick is used to control loud "p" pops, harsh cymbals, or any narrow-band problem.</p>
        `,
        question: {
          q: 'In a de-essing setup, why is the key signal high-pass filtered?',
          options: [
            'To boost the sibilant frequencies in the output',
            'So the compressor reacts only to high-frequency content (sibilance), not the whole vocal',
            'To reduce noise in the vocal',
            'It\'s purely cosmetic — the HPF doesn\'t change the behavior',
          ],
          correct: 1,
          explain: 'The HPF makes the compressor "blind" to vowels and bass content. It only reacts when high-frequency energy spikes — which is exactly when "sss" sounds occur.',
        },
      },
    ],
  },

  /* ---------- L5: Glue ---------- */
  {
    id: 'glue',
    title: 'Use case 4: Mix Glue',
    steps: [
      {
        usecase: 'glue',
        text: `
          <p>The fourth use case is subtler. On a drum bus or full mix, a gentle compressor can "glue" the elements
             together — making them feel like one cohesive thing rather than separate parts.</p>
          <p>Be clear on this: <strong>mix glue is not sidechain compression.</strong> The key and target are the
             same signal — the bus compresses itself. That's just normal compression on a bus.</p>
          <p>So why is it in this lesson? Because the SC HPF trick from de-essing applies here too. A big kick
             or bass note hitting a bus compressor can trigger a clamp-down that squashes the whole mix — not what
             you want. High-passing the key so the compressor ignores low-end energy is exactly the same technique:
             frequency-selective triggering. That's when bus compression becomes genuine sidechain compression, and
             it's a move you'll find on professional mix buses everywhere.</p>
        `,
        listenFor: 'Toggle Bypass. The compressed version should feel slightly more "together" — drums and bass moving as a unit.',
      },
      {
        usecase: 'glue',
        text: `
          <p>For glue, settings are gentle:</p>
          <ul>
            <li><strong>Threshold</strong> — set so you're only getting 1–3 dB of gain reduction on average.</li>
            <li><strong>Low ratio</strong> (1.5:1 to 2:1)</li>
            <li><strong>Medium attack</strong> (10–30 ms) so transients pass through</li>
            <li><strong>Medium-slow release</strong> (100–300 ms) — often "auto" on classic glue compressors</li>
            <li><strong>SC HPF</strong> — raise to ~80–100 Hz so a big kick or bass note doesn't over-trigger the compressor and clamp the whole mix.</li>
          </ul>
          <p>The output should look only slightly different from the input. Use the makeup gain to bring level back up after compression.</p>
        `,
        controls: ['threshold', 'ratio', 'attack', 'release', 'makeup', 'hpf'],
      },
      {
        text: `
          <p>Why does this "glue" things? Two reasons:</p>
          <ul>
            <li>Loud transients get rounded slightly, so individual hits stop poking out from the mix.</li>
            <li>The release of the compressor causes everything to swell back up together, in sync — which the ear hears as cohesion.</li>
          </ul>
          <p>The famous "SSL bus compressor" sound is exactly this: a 2:1 ratio, ~30 ms attack, auto release, on the master bus. You can hear it on countless records from the '80s onward.</p>
        `,
        question: {
          q: 'Why does glue compression use medium attack (10–30 ms) and a low ratio (1.5:1 to 2:1)?',
          options: [
            'To duck the bass under the kick aggressively',
            'To round transients gently and let mix elements swell back together for cohesion',
            'To remove sibilance from vocals',
            'To make the master bus as loud as possible',
          ],
          correct: 1,
          explain: 'Glue is subtle: a low ratio plus medium attack preserves transients while gently rounding peaks; the release lets everything swell back up together, which the ear hears as cohesion.',
        },
      },
    ],
  },

  /* ---------- L6: Wrap-up ---------- */
  {
    id: 'recap',
    title: 'Recap & next steps',
    steps: [
      {
        text: `
          <p>Four use cases, one mechanism. The only things that change are:</p>
          <ol>
            <li><strong>What you pick as the key</strong> — kick, voice, the same signal HPF'd, the bus itself.</li>
            <li><strong>How aggressive the settings are</strong> — pumping is loud and obvious; glue is invisible.</li>
            <li><strong>Whether you filter the key</strong> — only de-essing typically does this.</li>
          </ol>
          <p>Next steps:</p>
          <ul>
            <li>Open the <strong>Playground</strong> tab and try each use-case preset, then dial in your own version.</li>
            <li>Take the <strong>Quiz</strong> to check what stuck.</li>
            <li>Complete the <strong>Class Challenge</strong> for your instructor.</li>
          </ul>
          <p class="note">Pro tip: A/B bypass constantly. Trust your ears — if compression doesn't make it sound better,
             back the controls off.</p>
        `,
      },
    ],
  },
];
