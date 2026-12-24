# The Order Book

Free tool from Episode 58 on Jonathan Gatz's YouTube channel.

**[Open the Order Book](https://jonathangeorgegatz.github.io/order-book/)**: a custom-order tracker for florists, home
bakers and makers. Every order keeps a real due date, the price and deposits; the board reads past due, today, this week
and later, with what's left to collect on each order and two totals on top (still to collect this week, already paid in).
Overpayments are flagged instead of printed as minus signs, unreadable imported rows are set aside, and it installs to
your home screen, works offline and saves everything on your device only. Built with the same App Kit as the other free tools.

**[Build it yourself](https://jonathangeorgegatz.github.io/order-book/build.html)**: the five prompts from the episode, in
order, with what you should see after each one and the wrong turns to watch for.

`draft1_FIRST_BUILD_NOT_THE_TOOL.html` is the AI's first draft from the episode, kept runnable: it sorts dates as text, so
October lands first and the Thursday funeral last, and it prints a balance of `$-155.00`.
`engine.js` + `test.js` are the engine and its 23 checks (`node test.js`); `engine_v0_first_version.js` is the first
engine, which accepted February 30th (`node test.js engine_v0_first_version.js` shows that one failure).

The sample flower shop and its numbers are made up.
