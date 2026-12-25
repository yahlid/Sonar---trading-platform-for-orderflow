# Sonar---trading-platform-for-orderflow

An order-flow charting app that runs on your own computer. It has its own design and code and is not
affiliated with any other charting product or with Rithmic. It reads market data and never sends an order: the trading panel is for practice.

## Install on Windows
Download **Flowdex.Setup.exe** from the [newest release](https://github.com/yahlid/Sonar---trading-platform-for-orderflow/releases/latest), open it and press *Install*. Flowdex is then in the Start menu and on the desktop, and opens in its own window. It needs
no administrator password.

- **Windows says "Windows protected your PC"**: press *More info*, then *Run anyway*. It says this about every program without a paid certificate.
- **Data** at the top opens the start page: simulated market, live data, and your Rithmic login with a check of the connection.
- Your recordings, journal, settings and login are in the folder `%LOCALAPPDATA%\Tidemark` (the first name of the program; *Open my folder* on the start page). They stay when you update or uninstall.
- **To update**, press **Update** at the top. It appears when there is a new version. Flowdex downloads it, checks that it is the right file, closes for a moment and opens again. Nothing is installed until you press it.
  To go back to an older version, install that one from the [list of releases](https://github.com/yahlid/Sonar---trading-platform-for-orderflow/releases).
- **To remove it**, use *Installed apps* in the Windows settings.
- Pictures, spreadsheets and workspaces you save go to your Downloads folder. If something goes wrong, `flowdex.log` in your folder says why.

**Making a new version**: raise the number in `version.json`, write what is new there, and push. GitHub builds the setup file, installs it on a Windows machine, clicks through it and updates it.
Only if all of that works does it become a release, and every installed Flowdex then offers it.

## Connect Rithmic
1. Ask Lucid whether your account may use **R | Protocol API** with your own app. Do not connect before they say yes.
2. Get API access from Rithmic. They supply the address and the app name, and usually want to see a test first (below).
3. Press **Data**, then *Rithmic login*. The login stays on your computer, in the file `config.ini` in your folder. Keep that file private.
4. **Check the connection**: the button is under the login. It goes through your settings, the address, the login, the contract,
   live trades, the order book and past prices, and says in plain words what is wrong and whom to ask. It never shows your password.
5. Choose live data on the start page.

**Rithmic's test.** Before a new app may use a real system, Rithmic wants to see it log in to their test system and stay there. `cargo run --release -p rithmic-test` does only that. It can only
reach the system called "Rithmic Test", asks for the test login Rithmic gives you (not your Lucid login), and sends no orders. Flowdex itself never logs in to the order system.

This was tested against a pretend Rithmic server, not the real one. Before trusting it, compare prices, delta and single prints with a platform you already use.

## How the screen is organized
- **At the top**: chart, heatmap or TPO, then indicators, settings, alerts and replay, then the market, its price and the timeframe. Hold the pointer on an icon to see its name.
- **On the left**: the drawing tools. **At the bottom**: workspaces, the parts of the screen, the sound button, the clock and the trading hours.
- **Workspaces** remember their charts, parts and settings, and save themselves. Press **+** for a ready-made one. Click the open one again to
  rename, copy, delete or save it to a file.
- **Every part is separate**: charts, heatmaps, TPO, DOM, Tape, Practice trading, Events, News, Notes and limits, Journal and Indicators. Switch them on or off at the
  bottom, or press **+** to add one. A workspace holds up to six charts, all of the same market, each with its own view, timeframe, indicators and settings.
- **Move a part** by dragging its title. A mark shows where it will go: beside, above or below another one, in place of it, or along the whole edge.
  Drag the lines between them to resize.
- **Notes** is for writing down trades you made somewhere else, and for your limits. It cannot buy or sell.
- **The clock** at the bottom right: press it to choose a time zone. Next to it, **RTH** shows the day session only and **ETH** all hours.

## Moving a chart
The same on the chart, the heatmap and the TPO.
- **Wheel**: zoom in time. With Ctrl: around the pointer. With Shift, or sideways: scroll through time.
- **Drag the chart**: move it in any direction.
- **Drag or wheel on the prices**: stretch the price scale. Double-click it, or press **Auto**, to fit it again. The time scale works the same way.
- **Double-click an empty place** or Alt+R: back to the start view. On a tool or a drawing, a double-click opens its settings.
- **Zoom in** until the candles are wide enough, and they turn into a footprint.

## Drawing
Press a tool on the left, then click on the chart. The small arrow on a tool shows the others of its group, with a star to keep one in the floating bar.
- Click a drawing to change its color, width and text. Double-click it for all settings. **Template** saves a look, and can make it the standard for that tool.
- Drag a point to change it, or the drawing to move it. Delete removes it, Ctrl+Z takes the last step back, Ctrl+C and Ctrl+V copy it.
- The magnet snaps to open, high, low and close. The other buttons keep a tool switched on, lock all drawings, hide them, or remove them.
- Drawings show on every chart of that market. The **Object tree** in the right-click menu lists them.

- **Fixed range volume profile**: click the start and the end. The profile stands on the start line, volume to the right of it and delta to the left.
  Each side can show total volume, total trades or delta. The value area is orange and the rest yellow, very busy prices are red and very thin ones brown.
  The number of trades is only known where every single trade was loaded, not for older 1-minute bars.
  Its settings also have bought and sold side by side, ticks per row, only trades from a size, numbers, busy and thin prices (HVN and LVN), value area in %,
  the POC carried until the price comes back, an end that follows the last bar, and its own colors.

## Settings
**Double-click** a tool on the chart to change it right there: a bubble, a profile, VWAP, a level, a zone, a candle, or one of the charts below. The small window
floats next to it. Drag it by its top, and close it with Esc. The chart keeps working while it is open.

Press **Settings** for all of them, or right-click the chart. This window floats too and remembers where you put it. Every topic is one line with a switch.
Press its name to open what is under it, colors included. Less used settings are folded under a heading.
**Find a setting** searches all of them. **Chart templates** saves everything about a chart, to use on another one.

The right-click menu also copies the price, sets an alert or a line there, shows the bars as a table and removes all indicators at once (with a button to put them back).

## Colors
**Settings**, *Theme* has a dark and a light theme, and the text size of the charts. The colors of a tool are with its own settings: candles in *Symbol*,
bubbles in *Bubbles*, and so on. Each theme remembers what you changed in it, and *Undo all color changes* puts everything back. Indicator line colors are in the
Indicators window.

## The three views
- **Chart**: candles, hollow candles, OHLC bars or a line. Zoom in and they open into a footprint.
- **Heatmap**: heatmap of waiting orders over time, best bid and ask, and trades as bubbles. See below.
- **TPO**: one letter per 30 minutes. In the dark theme: green = single prints, cyan = tails, shaded box =
  value area (70% unless you change it), green row = POC, purple bar = first hour, white arrow = open, other arrow = close.

Scroll zooms, scrolling over the prices zooms price only, dragging moves, double-click on an empty place returns to live.

## The heatmap
Open **Heatmap** and press the style button (Bookmap, ATAS, DeepCharts or the colors of the theme). A style sets the
colors, the bubbles, the lines and the panels around the chart, and you can change each of those afterwards.
The **+** menu has a "Heatmap styles" workspace with the three next to each other.

**Show only the big ones.** Two filters sit above the heatmap:
- **Limit orders from**: hides every price with fewer contracts waiting. Drag the handle on the color scale, scroll over
  it, or type an exact number. The scale also shows which color a size has right now. Hiding small orders never changes
  the colors of the others. The column of waiting orders on the right counts only what passes, and marks for smaller orders are hidden too.
  **Auto** follows the market and hides the usual small sizes.
- **Bubbles from**: the fewest contracts a bubble must have. This is the total of the trades in that bubble, so zooming
  out, which joins more trades, brings some back. **All** shows every trade.

Both are remembered per chart and per market, because 50 contracts is a lot in one market and little in another.
They only hide things on the picture. The DOM, the numbers and the recordings always have everything.

**Bands are orders that are still waiting.** Color shows size. A band starts when the order is placed and ends at the
moment the orders are gone, and the space after it goes back to the background color. That happens when:
- **price goes through**: the orders were filled. Flowdex also removes them itself if a trade happens beyond them and
  the exchange's own message is late;
- **they are pulled**: the band stops although price was not there;
- **only small orders are left**: small orders are not drawn, so big ones stand out. How much **Auto** hides is set with
  *Auto hides* in the style menu. Type 1 above the heatmap to see everything.

Orders placed at that price later start a new band. Strong colors begin at sizes larger than 97% of the price levels
near the market in the last 15 minutes, so one huge order does not wash out the rest. *Brightness* adjusts this.
When you zoom out, each pixel shows the average size waiting during that time (the filter uses that average too), and *Widen thin bands* keeps large
orders visible.

**The price is one unbroken line**: red is the best ask, the green edge below it the best bid. When price jumps, the jump
is drawn as a solid piece. The line only stops where no data came in. Other looks are in the style menu under *Best bid and ask*.

**Bubbles are trades that happened.** Nothing is drawn before a trade. Bigger means more contracts, and the color shows
whether buyers or sellers were the aggressive side. You choose how trades are grouped into one bubble:
if they overlap at this zoom, at the same price, by time, or by volume. A bubble sits at the average time and price of its trades.

- Bubbles on a band and the band gets weaker: the orders are being filled.
- The band stops and there is no bubble: the orders were canceled.
- Many bubbles on a band and price does not pass: the orders are absorbing the trades.

To the right of the prices are the contracts traded at each price during the time on screen, and on the outside, facing
them, the orders waiting there now. In the DeepCharts style the prices are on the outside instead.

Only orders the exchange shows can be drawn. Hidden and iceberg quantity and stop orders are not visible.
Rithmic does not send past order books, so the live heatmap starts empty each time you start the app and keeps the last
4 hours. Earlier sessions are in **Replay**.

## Key levels
Dashed lines on the heatmap and the chart, with their names on the left or right. Choose them in **Settings**, *Key levels*.
- **Prior high, low, close**: of the last finished day session (9:30 to 16:00 New York time for NQ and ES).
- **Prior value high, value low, POC**: where 70% of that session's TPO letters are, and the price with the most.
- **Overnight high and low**: from 18:00 until the day session opens. They can still move until then.
- **Open, first hour high and low**: the first hour can still move until it is over, and only alerts after that.
- **VWAP**: from 18:00, as a curved line.

The next level above and below the screen is named at the edge, with how far away it is. An alert tells you when price reaches a level. It rings
again only after price has been well away from it, so a price that hovers around a level does not keep ringing.

## Large orders: placed, pulled, filled, refilled
Flowdex follows every large waiting order and compares two things ten times a second: how the size at its price changed, and how
much traded there. Marks appear on the Heatmap view, and everything is listed in the **Events** panel.

- **✓ Filled**: the order is gone and at least half of it traded at that price.
- **× Pulled**: most of it disappeared without trading. The person canceled or moved it. "Similar size appeared at…" means an order
  within 25% of that size showed up at most 12 ticks away within a second. It may or may not be the same person.
- **+ Placed** (off at first): a large order appeared and stayed for at least a second.
- **Tent with a number: possible iceberg**. The price was hit and the size came back, at least twice, and at least 2.5 times what was
  ever shown has traded there. Medium confidence: 4 refills, 3.5 times, half of the refills about the same size. High: 7 refills, 5 times,
  three quarters the same size. The number is what traded there. How much is still hidden can never be known.

What counts as large: more than 97% of the price levels within 200 ticks of the market, and at least 3 times the usual size there.
An order counts as gone when less than 35% of its size in the last half minute is left, and that half minute
also decides whether it was filled or pulled. An order that slowly shrinks to an ordinary size is no longer followed. On the chart you see the ones that were among the 30 largest of
their kind in the hour before them, and pulled orders only within 20 ticks of the price. You can set your own sizes.

The feed gives the total size per price, not single orders and not who placed them. So these are estimates, and nothing is
called spoofing. Rithmic also has an order-by-order feed. Flowdex does not use it yet; it needs that permission on your data account.

## Alerts
Press **Alerts** to choose what you want to be told about, with a message on screen, a sound, or a desktop notification.
Reaching a key level rings too, unless you turn it off. For a price alert, right-click a chart or type the price. It goes off once, when the price touches or passes it, and only for the
market that is open. The same alert at the same price is held back for 30 seconds. Alerts need Flowdex to be open.
The speaker at the bottom right turns every sound off or on. **Settings**, *Sound* has the volume, which alerts ring, and whether messages show on the screen.

## Recording and replay
With Rithmic, everything you see is saved minute by minute in the folder `recordings` on your computer: order book, trades and
events. Set `record = no` in `config.ini` in your folder to turn it off. Delete a folder in there to remove a recording. Recording stops by itself when less
than 2 GB of disk space is left. The simulated market is not recorded.

Press **Replay**, pick a day and hour, and press Play. You can go from a quarter of the speed to 10 times, drag to any moment, or step one
change at a time (left and right arrow, space to play). The order book is rebuilt from the recorded changes, and nothing from later is used.
Hours in which the app was closed were not recorded and are skipped. **Back to live** returns to the market.

## Signal check: do the marks work?
Press **Replay**, then *Check how well the marks work*. For every absorption mark, possible iceberg, filled or pulled large order, CVD disagreement and big trade in your
recordings it asks: if you had entered then, what came first, the target or the stop? You set the target, stop, time and costs.

- You enter at the first trade after the mark was known, not at the place where it is drawn. Automatic sizes come only from earlier data.
- One entry at a time for each kind of mark. If both were possible, the order of the real trades decides. A stop fills at the traded price, which can be worse than the stop.
- Next to it stands **Any moment**: entering in the same direction in the same hour without any mark. A mark is only worth something if it beats that.
- It says *Too few to say* below 100 entries or 5 days. After that it calls a mark better only when luck alone would give such a difference about once in 100 times.
  Six marks and several targets are many chances to be lucky, so be careful with a result that is only just good.

It needs days of recorded real data to be useful. On the simulated market it says nothing about the real one, and the two are never mixed.

## Practice trading
Press **Trading** at the bottom. It works like the order panel of a trading platform, but the orders are filled inside Flowdex. **No real order is ever sent**, and your
broker account is not involved. It works on live prices, simulated prices and in Replay.
- **MKT** buys or sells now, **BID** and **ASK** join the best price. For **LMT**, **STP** and **STP LMT** press the button, then click the price on the chart. Esc forgets it.
- **Qty** is a number of contracts. **Risk $** takes as many as fit that loss at your SL. You can trade MNQ while the chart shows NQ.
- **Right-click the chart** to buy or sell at market, or with a limit or stop at that price: point at a line and choose how many. **Flatten all** closes everything.
  Switch it off in Settings, Trading.
- **OCO Strategy** gives every new position an SL and a TP, and if you want, a stop that goes to your entry (**BE**) or follows the price (**Trail**). Distances are in ticks, points or money.
- On the chart, drag a line to move an order and press **X** to remove it. **TS** lets the stop follow the price, **BE** puts it at your entry, and the X of the position closes it.
- **Cancel** removes waiting orders, **Cancel and Flat** also closes the position. With **Link pending orders** the first waiting order that fills removes the others.
- A market order gets the prices that really wait in the book. A limit order fills when the price goes through it, or when as many contracts traded there as waited before you.
  Real fills can be worse: your orders are not in the real book, and there is no delay.
- The simulated market is made up again at every start and every change of the market. Trades from before stay in the journal, but not on the chart, since its prices are new.
- Finished trades go to the journal as practice. An open position is gone when you close Flowdex.

## Journal
Press **Journal** at the bottom. **I bought** and **I sold** write down a trade at the last price, and **I closed it** ends it. Or right-click the chart at the place
where you got in or out. These are notes to yourself. Nothing is sent to your broker, and Flowdex does not see your real trades.

- Each trade keeps its result, how far it went for you and against you, and your note. Click it to change the numbers.
- **Go to this moment** opens the recording 30 seconds before you got in.
- In **Replay** you can practice: write down what you would do, then keep playing. Trades appear on the chart only once the replay reaches them.
- Live trades, practice in replay and the simulated market each have their own list and total.
- Everything is in `recordings/journal.json`. **Save as a spreadsheet** makes a file for Excel or Google Sheets.

## Your limits
At the top of the Journal. Type the numbers from your Lucid dashboard, and it says how many contracts fit your stop, which limit decides, and how many micros would fit.
Flowdex cannot see your account and does not know Lucid's rules. Losses in live trades you wrote down are taken off, wins do not add room. The room to your max loss can move,
so type it again each day. It reminds you when the numbers are from an earlier day. It only calculates: it cannot stop you from trading.

## When data stops
If nothing arrives for 15 seconds, or the connection or the app stops, a message says **Not live**, the last price is crossed out, and
the DOM and the "waiting now" bars are emptied, so old orders are never shown as current. The heatmap stays blank for that time. If
buyers and sellers overlap for more than 5 seconds, a message was missed, and the whole order book is requested again.
Outside trading hours this message is normal.

## Timeframes
Use the buttons, or press the timeframe (or Other) to type your own: `10s`, `3m`, `2h` (up to 12h), `500t` trades, `2000v` contracts, `20r` ticks of range.

## What each order-flow event means here
- **Big trades**: fills on the same side within 50 ms are joined. Automatic size picks about 20 trades an hour.
  When the chart is squeezed, only the largest that fit are drawn. Show bought, sold or both. The largest are filled, the others are rings; other looks and the numbers are in its settings.
- **Imbalance** (bold): at least 3x the opposite side one row diagonally, and at least 10 contracts.
- **Stacked imbalance**: 3 or more imbalanced rows together. The zone stays until price trades through it.
- **CVD** (with a ring at the right: it fills to the right when more was bought and to the left when more was sold, and is full at the highest
  or lowest CVD on screen): everything bought minus everything sold, green above zero and red below. It starts from zero at 18:00 New York
  time, at the day open or at the left edge of the screen. You can leave out small trades.
- **Absorption** (short bar, arrow and number): within 10 seconds, at least this many contracts traded into one price and
  the price did not go more than 1 tick past it. Below the price: buyers absorbed the selling. Above: sellers absorbed the
  buying. The number is the contracts absorbed. It appears once the price has held, so a little later than the trades, and
  never changes afterwards. The automatic size aims for at most 30 marks an hour; it is worked out when the data loads,
  so set your own size if you want it fixed. It shows what traded, not proof that price will turn.

- **Price and CVD disagree** (thin line): the highest price for 3 minutes before and after is a swing high. If the next one within an
  hour is higher but CVD there is lower, buying got weaker. The reverse for lows. It can only be known 3 minutes later.
- **Bar above the DOM**: all orders waiting within 10 to 60 prices on each side. The percentage is (buy − sell) / (buy + sell).

All of these are in the **Indicators** window too, each with a switch and its own settings.
- **Unfinished auction** (dotted line): both buyers and sellers traded at the bar's extreme price.
- **Open single prints**: the part of earlier sessions' single prints that later trading has not touched.

## Your own indicators
Open **Indicators**, then add a ready-made one or choose **Write your own**. "What you can use" lists every
function. Indicators run in a sealed-off worker without network access and are stopped after 3 seconds.
Everything you set up is saved in `settings` in your folder. Save a workspace to a file as a backup.

## News events
This week's economic calendar is downloaded from Forex Factory's public file every 4 hours and drawn on the charts.
It has times, forecasts and previous values, and usually no actual results. It is not a live headline feed.
You can add your own events.

## Limits
- Past order books are not available from Rithmic. Only the time the app was running is recorded.
- Footprints, big trades and charts under 1 minute reach back `history_hours`; TPO and longer charts use
  1-minute bars for `history_days`. The profile spreads those older minutes evenly across their range.
- VWAP and CVD restart at 18:00 New York time unless you change it.
- A profile that counts only trades from a size needs single trades, so it leaves out the older 1-minute bars.
- CVD before the individual trades start (`history_hours`) comes from 1-minute bars; with a smallest trade size set, it
  starts where the individual trades start.
- Trades missed during a disconnect are not refilled until you restart.
- One market at a time: changing it changes every chart.
- Rithmic can limit simultaneous logins, so another open platform may conflict.

The typefaces are Open Sans and IBM Plex Sans Condensed, free to use under the license in `ui/fonts/LICENSE.txt`.

## For developers
Flowdex is written in Rust, with [Tauri](https://tauri.app) for its window. The screens are plain JavaScript without a build step.
[docs/CODE.md](docs/CODE.md) says what is where, how to run it and how to test it.
