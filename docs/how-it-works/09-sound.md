# 9. Sound

**What it does.** A soft click when the ruler snaps to a stop, like a dial clicking into
place. Nothing else: no background sound. Off until you press Sound.

**The idea.** Made in code with the Web Audio API, so there are no audio files or
licences. Each click is two tiny sounds played together:
- a 30 ms burst of random noise through a band-pass filter at 2.6 kHz, fading out in
  about 20 ms (the sharp "click");
- a quiet sine that falls from 420 Hz to 260 Hz in 30 ms (the "body", so it sounds like
  an object and not static).

Clicks are at least 80 ms apart so a fast scroll can't machine-gun them. Turning sound
on plays one click so you hear what you enabled.

Browsers only allow audio after a user gesture, which is why it starts from the button.

**Why no hum.** V1 had a low synth drone that deepened as you zoomed. It got cut in
review: background audio on a portfolio is more distracting than helpful.

**Files.** `src/audio/sound.ts`, `src/ui/sound-toggle.ts`.
