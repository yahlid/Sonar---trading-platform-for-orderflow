/* Starts the app. */

import { setUpHue } from './settings/hue-window.js';
import { syncSound } from './alerts/sound.js';
import { placeBars } from './app/bars.js';
import { tickClock } from './app/clock.js';
import { connect, setStatus, ws } from './app/connection.js';
import { frame } from './app/frame.js';
import { loadState } from './app/saved.js';
import { openTab } from './app/workspaces.js';
import { renderTools } from './drawings/toolbar.js';
import { bookSend } from './journal/trades.js';
import { market } from './market/data.js';
import { mergeNews } from './panels/news.js';
import { playback } from './replay/replay.js';
import { redraw, settings } from './state.js';
import { applyTheme } from './theme/theme.js';
import { setUpPopup } from './common/popup.js';
import { setUpFloating } from './common/floating.js';
import { setUpDrawingsToolbar } from './drawings/toolbar.js';
import { setUpDrawingsKeys } from './drawings/keys.js';
import { setUpEngine } from './indicators/engine.js';
import { setUpIndicatorsWindow } from './indicators/window.js';
import { setUpSound } from './alerts/sound.js';
import { setUpMenu } from './alerts/menu.js';
import { setUpDom } from './panels/dom.js';
import { setUpTape } from './panels/tape.js';
import { setUpEvents } from './panels/events.js';
import { setUpNews } from './panels/news.js';
import { setUpPanels } from './panels/panels.js';
import { setUpIndicatorList } from './panels/indicators.js';
import { setUpModules } from './tiles/modules.js';
import { setUpArrange } from './tiles/arrange.js';
import { setUpPanel } from './journal/panel.js';
import { setUpStudyWindow } from './study/window.js';
import { setUpReplay } from './replay/replay.js';
import { setUpControls } from './replay/controls.js';
import { setUpSettingsWindow } from './settings/window.js';
import { setUpCard } from './settings/card.js';
import { setUpColors } from './settings/colors.js';
import { setUpChartMenu } from './settings/chart-menu.js';
import { setUpSaved } from './app/saved.js';
import { setUpWorkspaces } from './app/workspaces.js';
import { setUpLayout } from './app/layout.js';
import { setUpAppToolbar } from './app/toolbar.js';
import { setUpBars } from './app/bars.js';
import { setUpClock } from './app/clock.js';
import { setUpConnection } from './app/connection.js';
import { setUpFrame } from './app/frame.js';
import { setUpAppKeys } from './app/keys.js';
import { setUpWindowKeys } from './app/window-keys.js';
import { setUpUpdate } from './app/update.js';

setUpEngine();
setUpHue();
setUpDrawingsToolbar();
setUpDrawingsKeys();
setUpStudyWindow();
setUpSaved();
setUpPopup();
setUpWorkspaces();
setUpAppToolbar();
setUpLayout();
setUpPanels();
setUpModules();
setUpArrange();
setUpIndicatorList();
setUpTape();
setUpColors();
setUpMenu();
setUpConnection();
setInterval(() => {
  // the page itself also notices when nothing arrives any more
  if (
    !playback.now &&
    ws?.readyState === 1 &&
    (market.status === 'live' || market.status === 'demo') &&
    performance.now() - market.at > 3000
  ) {
    market.bids = [];
    market.asks = [];
    setStatus('stale', 'The app stopped sending');
    redraw();
  }
}, 1000);
setUpFrame();
setUpAppKeys();
setUpWindowKeys();
setUpSound();
setUpSettingsWindow();
setUpCard();
setUpFloating();
setUpChartMenu();
setUpIndicatorsWindow();
setUpReplay();
setUpControls();
setUpBars();
setUpClock();
/* ---- start ---- */
loadState();
applyTheme();
placeBars();
openTab(settings.tab);
renderTools();
syncSound();
setInterval(tickClock, 1000);
Promise.all([400, 500, 600].map(w => document.fonts.load(`${w} 12px "Plex Condensed"`))).then(redraw, () => {});
setUpEvents();
setUpDom();
setUpPanel();
setUpNews();
mergeNews();
bookSend();
connect();
frame();
setUpUpdate();
