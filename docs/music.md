# The music

One original piece in three cuts, all in `src/renderer/src/music`. It was made for this app from sums of sine waves and shaped noise. Nothing in it was recorded, sampled or licensed.

- `bed.opus`: a quiet loop for the opening and for the end of the story, where people read at their own pace.
- `story.opus`: follows the story scene by scene. Its highest point falls where the sand turns to gold. Moving a scene in `Story.tsx` means cutting this again.
- `app.opus`: the whole piece, for people who switch on music while they work.

To change it, in `scripts/music`, with Python, numpy and scipy: `python piece.py` makes the app's loop, `python cuts.py bed` and `python cuts.py story` the others. Each writes a WAV file. Turn it into the app's format with `ffmpeg -i story.wav -c:a libopus -b:a 112k story.opus`.
