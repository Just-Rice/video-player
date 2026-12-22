# Reelbox design rules

Read this before changing any screen. If a screen and this file disagree, one of them is a bug.

## The idea

**Genre: loud.** Reelbox is a shelf of video boxes. Every video gets its own printed sleeve, made
from its title, its picture and its running time. The skin is loud; the layout under it is strict.

**The one signature moment:** the shelf of sleeves on the home page. Everything else supports it.
Opening a box turns the whole player page into that sleeve's colour.

## One job per screen

| Screen | Its job |
| --- | --- |
| Home | Pick a tape |
| Series | Pick an episode |
| Player | Watch, and dress the box |
| Manage | Keep the shelf in order |

## Tokens (in `css/styles.css`, `:root`)

- **Shelf yellow** `#FFC21A` is the ground of every screen except series and player, which take their sleeve's colour.
- **Ink** `#14110B` for text, borders, the shelf board and the tape deck. **Cream** `#FFF6DF` for keys and panels.
- **Sleeve colours** live in `js/sleeves.js` (`THEMES`) and nowhere else. Each has a ground, an ink, an
  accent, and an accent that is safe for lettering. New ones must pass `tests/sleeves.test.mjs`.
- **One typeface:** Archivo, from 62% to 125% width and 400 to 900 weight. Loudness comes from width and weight, never a second font.
- **Spacing:** 4, 8, 12, 16, 24, 32, 48. **Corners:** 3px for sleeves and spines, 8px for keys and panels, full for pills.
- **Lines:** 3px ink. **Touch targets:** 44px or more.
- **Icons:** one set, 24px grid, 2px round line (`js/icons.js`).

## Lettering

Big words are SVG text stretched to fill their line exactly (`fit()` in `js/sleeves.js`). It picks the
line breaks and widths, so a title never needs to be written to fit. Text that is only stretched for
show always has a plain copy for screen readers.

## Motion

Things have weight and settle. A box lifts and tips when pointed at. Keys go down when pressed. The
reels turn while the tape plays, and one empties as the other fills. Nothing loops for decoration, and
all of it stops under "reduce motion".

## Voice

A friendly person behind the counter. Short, plain, specific. "Picked up at 2:14", not "Playback resumed".

## Every state, thought through

For every action, the person must be able to answer three questions.

1. **What just happened?** Say it, with the real name or number in it. Buttons say "Saving…" while they save.
2. **Can I take it back?** Anything that removes or changes something offers **Undo** in the message.
3. **What do I do next?** Empty, broken and finished screens always carry a button.

One pattern for all three kinds of screen (`panel()` in `js/app.js`): big words, one honest sentence, one or two keys.

| Moment | Big words | The way out |
| --- | --- | --- |
| Nothing uploaded | Nothing on the shelf | Add a video |
| No search match | No tape called that | Show everything |
| My List is empty | Your list is blank | Back to the shelf |
| Gallery won't load | The shelf is stuck | Try again, and it retries by itself when the connection returns |
| Connection drops while watching | The tape slipped | Pick up at the same second; also by itself when back online |
| Browser can't play the file | The tape got chewed | Play the spare copy |
| Sign-in ran out | Sign in again | Nothing typed is lost |
| Video ends | Rewound | Play the next one now, or stay here |
| Last video ends | Rewound | Watch it again, or back to the shelf |

A failed save never leaves the screen showing something that wasn't saved.
