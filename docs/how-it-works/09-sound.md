# 9. Sound

**What it does.** A low hum that deepens as you zoom in, and a tick when the ruler snaps
to a stop. Off until you press Sound.

**The idea.** All made in code with the Web Audio API, so there are no audio files or
licences.
- Hum: two slightly detuned sawtooth oscillators plus a sine an octave below, through a
  low-pass filter. Pitch falls one octave over the whole zoom (110 Hz to 55 Hz):
  `f = 110 * 2^((z - 7.5) / 16)`. It swells a little with zoom speed.
- Tick: a 40 ms sine blip with a falling pitch; softer ticks at each power of ten.

Browsers only allow audio after a user gesture, which is why it starts from the button.

**Files.** `src/audio/sound.ts`, `src/ui/sound-toggle.ts`.
