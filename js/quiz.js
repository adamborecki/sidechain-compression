// ========================================
// Sidechain — Quiz Questions
// Mix of concept, control, and use-case questions.
// ========================================

export const QUESTIONS = [
  {
    q: 'What does the "key" (or "trigger") signal in sidechain compression do?',
    options: [
      'It is the signal that gets compressed.',
      'It is the signal whose level controls when compression happens.',
      'It is the makeup-gain reference signal.',
      'It is the dry signal mixed back in at the end.',
    ],
    correct: 1,
    explain: 'The key signal feeds the detector. The detector decides when to apply gain reduction to the target.',
  },
  {
    q: 'In a classic four-on-the-floor EDM track, what do producers route as the key?',
    options: [
      'The hi-hat',
      'The vocal',
      'The kick drum',
      'The reverb send',
    ],
    correct: 2,
    explain: 'Pumping the bass against the kick is the textbook EDM use case.',
  },
  {
    q: 'A 4:1 ratio means:',
    options: [
      'For every 4 dB above threshold, only 1 dB comes through the output.',
      'The output is 4× louder than the input.',
      'The compressor turns the signal up by 4 dB.',
      'The attack is 4× faster than the release.',
    ],
    correct: 0,
    explain: 'Ratio is input-over-output above the threshold. 4:1 means 4 dB in, 1 dB out.',
  },
  {
    q: 'Which attack/release combination is most appropriate for EDM kick → bass pumping?',
    options: [
      'Attack 100 ms, release 1000 ms',
      'Attack 1–10 ms, release 80–200 ms',
      'Attack 50 ms, release 50 ms',
      'Attack 0 ms, release 0 ms',
    ],
    correct: 1,
    explain: 'Fast attack to clamp on the kick, medium release so the bass swells back smoothly between kicks.',
  },
  {
    q: 'In broadcast ducking (voice → music), why is a slow release usually better than a fast one?',
    options: [
      'Slow release saves CPU.',
      'Slow release prevents the music from popping back up jarringly between words.',
      'Slow release adds reverb.',
      'Fast release is required by FCC rules.',
    ],
    correct: 1,
    explain: 'You want the music to recover smoothly across pauses, not flicker up and down on every breath.',
  },
  {
    q: 'A de-esser is essentially a sidechain compressor where:',
    options: [
      'The key is a different track entirely.',
      'The key is the same vocal signal, with a high-pass filter so only sibilant frequencies trigger compression.',
      'There is no key — it\'s just a regular compressor.',
      'The compression is applied only to the high frequencies, never the lows.',
    ],
    correct: 1,
    explain: 'Same signal in, but the key is HPF\'d so the detector only reacts to "sss" energy. The whole vocal ducks briefly during sibilants.',
  },
  {
    q: 'What does the SC HPF (sidechain high-pass filter) primarily affect?',
    options: [
      'The frequency content of the output signal.',
      'The makeup gain.',
      'Which frequencies in the key signal are allowed to trigger gain reduction.',
      'The release time of the compressor.',
    ],
    correct: 2,
    explain: 'SC HPF filters the key (detector input) only. The output signal itself is not filtered.',
  },
  {
    q: 'Mix glue compression typically uses:',
    options: [
      '10:1 ratio, 0 ms attack, 12+ dB of gain reduction',
      '1.5:1–2:1 ratio, 10–30 ms attack, 1–3 dB of gain reduction',
      '20:1 ratio with a -60 dB threshold',
      'Sidechain HPF set to 8 kHz',
    ],
    correct: 1,
    explain: 'Glue is meant to be subtle — gentle ratio, attack slow enough to let transients through, just a couple dB of GR on average.',
  },
  {
    q: 'You set up sidechain compression but hear no ducking at all. Most likely cause?',
    options: [
      'The threshold is too high (the key never crosses it).',
      'The release is too short.',
      'The makeup gain is too low.',
      'The HPF cutoff is too low.',
    ],
    correct: 0,
    explain: 'If the key signal never exceeds threshold, no compression happens. Lower the threshold until the GR meter starts moving.',
  },
  {
    q: 'In broadcast ducking, the host\'s voice is the key. What happens to the voice itself in the sidechain compressor?',
    options: [
      'It is also compressed by 6 dB.',
      'It passes through unaffected by the sidechain compressor — only the music target is compressed.',
      'It is muted and replaced by the music.',
      'It is reverbed automatically.',
    ],
    correct: 1,
    explain: 'The key signal is only used as a trigger. The compressor never touches it. Only the target (music) gets ducked.',
  },
  {
    q: 'Which is NOT a typical sidechain use case?',
    options: [
      'Ducking a music bed under a voiceover',
      'Pumping a bass against a kick',
      'Adding reverb to a vocal',
      'De-essing a sibilant vocal',
    ],
    correct: 2,
    explain: 'Reverb is a time-based effect, not compression. Sidechain is about controlling level dynamically.',
  },
  {
    q: 'Why is a "ratio" of 1:1 effectively no compression?',
    options: [
      'Because the threshold is bypassed.',
      'Because 1 dB above threshold passes as 1 dB out — no reduction is applied.',
      'Because the attack becomes 0.',
      'Because makeup gain is doubled.',
    ],
    correct: 1,
    explain: '1:1 means input above threshold equals output above threshold. No gain reduction.',
  },
  {
    q: 'For aggressive EDM pumping, you want the bass to "breathe" loudly between kicks. Which release is best?',
    options: [
      'Release matched to roughly the time between kicks (e.g. 250 ms at 120 BPM)',
      'Release of 0 ms',
      'Release longer than 2 seconds',
      'Release of exactly 1 ms regardless of tempo',
    ],
    correct: 0,
    explain: 'A release that matches the gap between kicks lets the bass swell back to full volume right before the next kick lands — that\'s the audible pump.',
  },
  {
    q: 'A producer says "the mix sounds like separate parts, not a unit." Which sidechain technique fits?',
    options: [
      'Aggressive EDM pumping with kick as key',
      'Mix glue compression on the bus',
      'De-essing the kick',
      'Ducking the bass under the snare',
    ],
    correct: 1,
    explain: 'Glue compression is exactly the tool for cohesion — it makes individual elements move together as one.',
  },
  {
    q: 'Makeup gain in a compressor:',
    options: [
      'Lowers the threshold automatically.',
      'Adds gain after compression to compensate for the level reduction.',
      'Filters out unwanted frequencies.',
      'Sets the attack time.',
    ],
    correct: 1,
    explain: 'Compression reduces level. Makeup gain adds level back so the compressed signal matches the bypass level for fair A/B.',
  },
];
